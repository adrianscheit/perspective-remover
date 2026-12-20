import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

export interface TransformResult {
  readonly status: string;
  readonly width: number;
  readonly height: number;
}

export interface PngSize {
  readonly width: number;
  readonly height: number;
}

export interface SamplePoint {
  readonly name: string;
  readonly x: number;
  readonly y: number;
}

export interface NormalizedPoint {
  readonly x: number;
  readonly y: number;
}

export async function createMockPhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 300;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context unavailable");
    context.fillStyle = "#dc2626";
    context.fillRect(72, 60, 128, 180);
    context.fillStyle = "#2563eb";
    context.fillRect(200, 60, 128, 180);
    return canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
  });
  return Buffer.from(base64, "base64");
}

export async function loadMockPhoto(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator("#fileInput").setInputFiles({
    name: "mock-photo.png",
    mimeType: "image/png",
    buffer: await createMockPhoto(page),
  });
  await expect(page.locator("#stagePoints")).toBeVisible();
}

export async function applyTransform(
  page: Page,
  strategy: "centered-pinhole" | "user-provided",
  ratio?: number,
): Promise<TransformResult> {
  await page.locator("#ratioStrategySelect").selectOption(strategy);
  if (strategy === "user-provided") {
    if (ratio === undefined) throw new Error("A user-provided ratio is required");
    await expect(page.locator("#userRatioControls")).toBeVisible();
    await page.locator("#userRatioInput").fill(String(ratio));
  } else {
    await expect(page.locator("#userRatioControls")).toBeHidden();
  }

  await page.locator("#applyButton").click();
  await expect(page.locator("#stageCrop")).toBeVisible();
  const status = await page.locator("#status").innerText();
  expect(status).toContain("Transform applied");
  const dimensions = status.match(/(\d+) × (\d+)px/);
  if (!dimensions) throw new Error(`Transform dimensions were not reported: ${status}`);
  return {
    status,
    width: Number(dimensions[1]),
    height: Number(dimensions[2]),
  };
}

export async function exportPng(page: Page): Promise<Buffer> {
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#exportButton").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/-perspective-removed-.*\.png$/);

  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  if (!downloadPath) throw new Error("Exported image was not saved");
  return readFile(downloadPath);
}

export function readPngSize(png: Buffer): PngSize {
  expect(png.toString("ascii", 1, 4)).toBe("PNG");
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
  };
}

export async function samplePngPixels(
  page: Page,
  png: Buffer,
  points: readonly SamplePoint[],
): Promise<Record<string, number[]>> {
  return page.evaluate(async ({ base64, samples }) => {
    const image = new Image();
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    image.src = url;
    try {
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D context unavailable");
      context.drawImage(image, 0, 0);
      const result: Record<string, number[]> = {};
      for (const sample of samples) {
        if (sample.x < 0 || sample.y < 0 || sample.x >= image.naturalWidth || sample.y >= image.naturalHeight) {
          throw new Error(`Sample point ${sample.name} is outside the exported image`);
        }
        result[sample.name] = Array.from(context.getImageData(sample.x, sample.y, 1, 1).data);
      }
      return result;
    } finally {
      URL.revokeObjectURL(url);
    }
  }, { base64: png.toString("base64"), samples: points });
}

export async function canvasClientPoint(
  page: Page,
  previewSize: PngSize,
  normalized: NormalizedPoint,
): Promise<{ x: number; y: number }> {
  return page.locator("#sourceCanvas").evaluate((canvas, { size, point }) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / size.width, rect.height / size.height);
    const offsetX = (rect.width - size.width * scale) / 2;
    const offsetY = (rect.height - size.height * scale) / 2;
    return {
      x: rect.left + offsetX + point.x * size.width * scale,
      y: rect.top + offsetY + point.y * size.height * scale,
    };
  }, { size: previewSize, point: normalized });
}
