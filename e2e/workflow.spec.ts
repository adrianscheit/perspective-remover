import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createMockPhoto } from "./utils";

const strategyCases = [
  { strategy: "centered-pinhole", ratio: 256 / 180 },
  { strategy: "user-provided", ratio: 2 },
] as const;

for (const strategyCase of strategyCases) {
  test(`transforms, crops, and exports a photo with ${strategyCase.strategy}`, async ({ page }) => {
    await page.goto("/");
    await page.locator("#fileInput").setInputFiles({
      name: "mock-photo.png",
      mimeType: "image/png",
      buffer: await createMockPhoto(page),
    });

    await expect(page.locator("#stagePoints")).toBeVisible();
    await page.locator("#ratioStrategySelect").selectOption(strategyCase.strategy);

    if (strategyCase.strategy === "user-provided") {
      await expect(page.locator("#userRatioControls")).toBeVisible();
      await page.locator("#userRatioInput").fill(String(strategyCase.ratio));
    } else {
      await expect(page.locator("#userRatioControls")).toBeHidden();
    }

    await page.locator("#applyButton").click();
    await expect(page.locator("#stageCrop")).toBeVisible();
    const transformStatus = await page.locator("#status").innerText();
    expect(transformStatus).toContain("Transform applied");
    const transformDimensions = transformStatus.match(/(\d+) × (\d+)px/);
    expect(transformDimensions).not.toBeNull();
    if (!transformDimensions) throw new Error("Transform dimensions were not reported");

    const downloadPromise = page.waitForEvent("download");
    await page.locator("#exportButton").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/-perspective-removed-.*\.png$/);

    const downloadPath = await download.path();
    expect(downloadPath).not.toBeNull();
    if (!downloadPath) throw new Error("Exported image was not saved");
    const png = await readFile(downloadPath);
    expect(png.toString("ascii", 1, 4)).toBe("PNG");

    const exportedImage = {
      width: png.readUInt32BE(16),
      height: png.readUInt32BE(20),
    };
    expect(exportedImage.width).toBeLessThan(Number(transformDimensions[1]));
    expect(exportedImage.height).toBeLessThan(Number(transformDimensions[2]));
    expect(
      exportedImage.width / exportedImage.height,
      `Exported ${exportedImage.width}x${exportedImage.height}; transform status: ${transformStatus}`,
    ).toBeCloseTo(strategyCase.ratio, 1);

    const samples = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D context unavailable");
      context.drawImage(image, 0, 0);
      const sample = (x: number) => Array.from(
        context.getImageData(Math.floor(image.naturalWidth * x), Math.floor(image.naturalHeight / 2), 1, 1).data,
      );
      return { left: sample(0.25), right: sample(0.75) };
    }, png.toString("base64"));

    expect(samples.left[0]).toBeGreaterThan(180);
    expect(samples.left[1]).toBeLessThan(80);
    expect(samples.right[2]).toBeGreaterThan(180);
    expect(samples.right[0]).toBeLessThan(80);
    expect(samples.left[3]).toBe(255);
    expect(samples.right[3]).toBe(255);
  });
}
