import { describe, expect, test } from "bun:test";
import { MAX_OUTPUT_LONG_SIDE, outputSize, selectionOutputSize } from "../src/output-size";
import type { Quad } from "../src/types";

function rectangleQuad(left: number, top: number, width: number, height: number): Quad {
  return [
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ];
}

describe("outputSize", () => {
  test("caps a square output at the maximum long side", () => {
    expect(MAX_OUTPUT_LONG_SIDE).toBe(4096);
    expect(outputSize(1, 1)).toEqual({ width: 4096, height: 4096 });
  });

  test("preserves a wide ratio under the cap", () => {
    expect(outputSize(16, 9)).toEqual({ width: 4096, height: 2304 });
  });

  test("preserves a tall ratio under the cap", () => {
    expect(outputSize(9, 16)).toEqual({ width: 2304, height: 4096 });
  });

  test("respects a custom maximum long side", () => {
    expect(outputSize(4, 3, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(outputSize(3, 4, 2000)).toEqual({ width: 1500, height: 2000 });
  });

  test("rejects invalid ratios and limits", () => {
    expect(() => outputSize(0, 1)).toThrow();
    expect(() => outputSize(1, Number.NaN)).toThrow();
    expect(() => outputSize(1, 1, 0)).toThrow();
    expect(() => outputSize(1, 1, Number.NaN)).toThrow();
  });
});

describe("selectionOutputSize", () => {
  test("matches the selected area size without upscaling", () => {
    const quad = rectangleQuad(72, 60, 256, 180);
    expect(selectionOutputSize(quad, 256 / 180)).toEqual({ width: 256, height: 180 });
  });

  test("keeps a tiny selection small", () => {
    const quad = rectangleQuad(10, 20, 10, 5);
    expect(selectionOutputSize(quad, 2)).toEqual({ width: 10, height: 5 });
  });

  test("caps a large selection at the maximum long side", () => {
    const quad = rectangleQuad(0, 0, 8000, 6000);
    expect(selectionOutputSize(quad, 4 / 3)).toEqual({ width: 4096, height: 3072 });
  });

  test("caps a tall selection at the maximum long side", () => {
    const quad = rectangleQuad(0, 0, 3000, 8000);
    expect(selectionOutputSize(quad, 3000 / 8000)).toEqual({ width: 1536, height: 4096 });
  });

  test("uses the longer opposite edge for perspective quads", () => {
    const quad: Quad = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 200, y: 150 },
      { x: 0, y: 150 },
    ];
    expect(selectionOutputSize(quad, 1)).toEqual({ width: 200, height: 200 });
  });

  test("respects a custom maximum long side", () => {
    const quad = rectangleQuad(0, 0, 8000, 6000);
    expect(selectionOutputSize(quad, 4 / 3, 2000)).toEqual({ width: 2000, height: 1500 });
  });

  test("rejects invalid ratios, limits, and corners", () => {
    const quad = rectangleQuad(0, 0, 100, 100);
    expect(() => selectionOutputSize(quad, 0)).toThrow();
    expect(() => selectionOutputSize(quad, Number.NaN)).toThrow();
    expect(() => selectionOutputSize(quad, 1, 0)).toThrow();
    expect(() => selectionOutputSize(rectangleQuad(5, 5, 0, 0), 1)).toThrow();
    const nonFinite: Quad = [
      { x: 0, y: 0 },
      { x: Number.NaN, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(() => selectionOutputSize(nonFinite, 1)).toThrow();
  });
});
