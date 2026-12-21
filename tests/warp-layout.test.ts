import { describe, expect, test } from "bun:test";
import { transformPoint } from "../src/geometry";
import type { Point, Quad } from "../src/types";
import { WarpLayout } from "../src/warp-layout";

const fullImage: Quad = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

function expectPoint(actual: Point, expected: Point, precision = 6): void {
  expect(actual.x).toBeCloseTo(expected.x, precision);
  expect(actual.y).toBeCloseTo(expected.y, precision);
}

describe("warp layout", () => {
  test("maps the full image selection without shifting or scaling", () => {
    const layout = new WarpLayout(fullImage, { width: 100, height: 100 }, { width: 100, height: 100 });

    expect(layout.canvasSize).toEqual({ width: 100, height: 100 });
    layout.photoOutline.forEach((point, index) => expectPoint(point, fullImage[index]!));
    layout.photoOutline.forEach((canvasPoint, index) => {
      const sourcePoint = transformPoint(layout.destinationToSource, canvasPoint);
      expectPoint(sourcePoint, fullImage[index]!);
    });
  });

  test("keeps the photo outline around an inner selection", () => {
    const selection: Quad = [
      { x: 20, y: 20 },
      { x: 180, y: 20 },
      { x: 180, y: 80 },
      { x: 20, y: 80 },
    ];
    const layout = new WarpLayout(selection, { width: 200, height: 100 }, { width: 160, height: 60 });

    expect(layout.canvasSize).toEqual({ width: 200, height: 100 });
    const expectedImage: Quad = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 100 },
      { x: 0, y: 100 },
    ];
    layout.photoOutline.forEach((point, index) => expectPoint(point, expectedImage[index]!));
    layout.photoOutline.forEach((canvasPoint, index) => {
      const sourcePoint = transformPoint(layout.destinationToSource, canvasPoint);
      expectPoint(sourcePoint, expectedImage[index]!);
    });
  });

  test("computes the transformed photo outline for a perspective selection", () => {
    const selection: Quad = [
      { x: 100, y: 50 },
      { x: 300, y: 50 },
      { x: 340, y: 250 },
      { x: 60, y: 250 },
    ];
    const layout = new WarpLayout(selection, { width: 400, height: 300 }, { width: 200, height: 100 });

    expect(layout.canvasSize).toEqual({ width: 445, height: 156 });

    const expectedImage: Quad = [
      { x: 0, y: 0 },
      { x: 444.444444, y: 0 },
      { x: 355.555556, y: 155.555556 },
      { x: 88.888889, y: 155.555556 },
    ];
    layout.photoOutline.forEach((point, index) => expectPoint(point, expectedImage[index]!));
  });

  test("destinationToSource maps the transformed photo outline back onto the source bounds", () => {
    const selection: Quad = [
      { x: 100, y: 50 },
      { x: 300, y: 50 },
      { x: 340, y: 250 },
      { x: 60, y: 250 },
    ];
    const layout = new WarpLayout(selection, { width: 400, height: 300 }, { width: 200, height: 100 });
    const sourceCorners: Quad = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 300 },
      { x: 0, y: 300 },
    ];

    layout.photoOutline.forEach((canvasPoint, index) => {
      const sourcePoint = transformPoint(layout.destinationToSource, canvasPoint);
      expectPoint(sourcePoint, sourceCorners[index]!, 3);
    });
  });

  test("rejects a degenerate selection", () => {
    const collinear: Quad = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 20 },
      { x: 30, y: 30 },
    ];
    expect(() => new WarpLayout(collinear, { width: 100, height: 100 }, { width: 100, height: 100 })).toThrow();
  });
});

describe("fit warp layout", () => {
  const selection: Quad = [
    { x: 100, y: 50 },
    { x: 300, y: 50 },
    { x: 340, y: 250 },
    { x: 60, y: 250 },
  ];

  test("keeps the desired size when the transformed photo fits", () => {
    const fitted = WarpLayout.fit(fullImage, { width: 100, height: 100 }, { width: 100, height: 100 });
    expect(fitted.destinationSize).toEqual({ width: 100, height: 100 });
    expect(fitted.warpLayout.canvasSize).toEqual({ width: 100, height: 100 });
  });

  test("scales down when the transformed photo exceeds the pixel budget", () => {
    const fitted = WarpLayout.fit(
      selection,
      { width: 400, height: 300 },
      { width: 200, height: 100 },
      { maxDimension: 16000, maxPixels: 60_000 },
    );
    expect(fitted.warpLayout.canvasSize.width * fitted.warpLayout.canvasSize.height).toBeLessThanOrEqual(60_000);
    expect(fitted.destinationSize.width).toBeLessThan(200);
    expect(fitted.destinationSize.height).toBeLessThan(100);
    expect(fitted.destinationSize.width / fitted.destinationSize.height).toBeCloseTo(2, 1);
  });

  test("scales down when the transformed photo exceeds the dimension limit", () => {
    const fitted = WarpLayout.fit(
      selection,
      { width: 400, height: 300 },
      { width: 200, height: 100 },
      { maxDimension: 200, maxPixels: Number.MAX_SAFE_INTEGER },
    );
    expect(fitted.warpLayout.canvasSize.width).toBeLessThanOrEqual(200);
    expect(fitted.warpLayout.canvasSize.height).toBeLessThanOrEqual(200);
    expect(fitted.destinationSize).not.toEqual({ width: 200, height: 100 });
  });

  test("rejects a degenerate selection", () => {
    const collinear: Quad = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 20 },
      { x: 30, y: 30 },
    ];
    expect(() => WarpLayout.fit(collinear, { width: 100, height: 100 }, { width: 100, height: 100 })).toThrow();
  });
});
