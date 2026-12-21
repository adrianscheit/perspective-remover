import { expect, test, type Page } from "@playwright/test";
import type { Bounds, Point, RectSize } from "../src/types";
import {
  applyTransform,
  canvasClientPoint,
  exportPng,
  loadMockPhoto,
  readPngSize,
  samplePngPixels,
} from "./utils";

async function dragCropHandle(
  page: Page,
  previewSize: RectSize,
  from: Point,
  to: Point,
): Promise<void> {
  let start = await canvasClientPoint(page, previewSize, from);
  const end = await canvasClientPoint(page, previewSize, to);
  const viewport = page.viewportSize();
  if (viewport) {
    start = {
      x: Math.min(Math.max(start.x, 1), viewport.width - 1),
      y: Math.min(Math.max(start.y, 1), viewport.height - 1),
    };
  }
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
}

test("exports exactly the area selected by the crop frame", async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1200 });
  await loadMockPhoto(page);
  const transform = await applyTransform(page, "centered-pinhole");
  const previewSize: RectSize = { width: transform.width, height: transform.height };

  const targetCrop: Bounds = { left: 0.18, top: 0.2, right: 0.82, bottom: 0.8 };
  let currentCrop: Bounds = { left: 0, top: 0, right: 1, bottom: 1 };

  await dragCropHandle(
    page,
    previewSize,
    { x: currentCrop.left, y: currentCrop.top },
    { x: targetCrop.left, y: targetCrop.top },
  );
  currentCrop = { ...currentCrop, left: targetCrop.left, top: targetCrop.top };

  await dragCropHandle(
    page,
    previewSize,
    { x: currentCrop.right, y: currentCrop.top },
    { x: targetCrop.right, y: targetCrop.top },
  );
  currentCrop = { ...currentCrop, right: targetCrop.right, top: targetCrop.top };

  await dragCropHandle(
    page,
    previewSize,
    { x: currentCrop.right, y: currentCrop.bottom },
    { x: targetCrop.right, y: targetCrop.bottom },
  );
  currentCrop = { ...currentCrop, right: targetCrop.right, bottom: targetCrop.bottom };

  const png = await exportPng(page);
  const exportedImage = readPngSize(png);
  const expectedWidth = Math.round(targetCrop.right * transform.width) - Math.round(targetCrop.left * transform.width);
  const expectedHeight = Math.round(targetCrop.bottom * transform.height) - Math.round(targetCrop.top * transform.height);
  expect(exportedImage).toEqual({ width: expectedWidth, height: expectedHeight });

  const leftX = Math.floor(exportedImage.width * 0.25);
  const rightX = Math.floor(exportedImage.width * 0.75);
  const topY = Math.floor(exportedImage.height * 0.25);
  const bottomY = Math.floor(exportedImage.height * 0.75);
  const samples = await samplePngPixels(page, png, [
    { name: "topLeft", x: 0, y: 0 },
    { name: "leftTop", x: leftX, y: topY },
    { name: "leftBottom", x: leftX, y: bottomY },
    { name: "rightTop", x: rightX, y: topY },
    { name: "rightBottom", x: rightX, y: bottomY },
  ]);

  expect(samples.topLeft).toEqual([220, 38, 38, 255]);
  expect(samples.leftTop).toEqual([220, 38, 38, 255]);
  expect(samples.leftBottom).toEqual([220, 38, 38, 255]);
  expect(samples.rightTop).toEqual([37, 99, 235, 255]);
  expect(samples.rightBottom).toEqual([37, 99, 235, 255]);
});