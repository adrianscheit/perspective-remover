import { expect, test } from "@playwright/test";
import {
  applyTransform,
  exportPng,
  loadMockPhoto,
  readPngSize,
  samplePngPixels,
} from "./utils";

const strategyCases = [
  { strategy: "centered-pinhole", ratio: 256 / 180 },
  { strategy: "user-provided", ratio: 2 },
] as const;

for (const strategyCase of strategyCases) {
  test(`transforms and exports a photo with ${strategyCase.strategy}`, async ({ page }) => {
    await loadMockPhoto(page);
    await applyTransform(page, strategyCase.strategy, strategyCase.ratio);

    const png = await exportPng(page);
    const exportedImage = readPngSize(png);

    const samples = await samplePngPixels(page, png, [
      { name: "left", x: Math.floor(exportedImage.width * 0.25), y: Math.floor(exportedImage.height / 2) },
      { name: "right", x: Math.floor(exportedImage.width * 0.75), y: Math.floor(exportedImage.height / 2) },
    ]);

    expect(samples.left![0]).toBeGreaterThan(180);
    expect(samples.left![1]).toBeLessThan(80);
    expect(samples.right![2]).toBeGreaterThan(180);
    expect(samples.right![0]).toBeLessThan(80);
    expect(samples.left![3]).toBe(255);
    expect(samples.right![3]).toBe(255);
  });
}
