import { describe, expect, test } from "bun:test";
import {
  homographyFromPoints,
  invert3x3,
  isConvexQuad,
  moveCropEdge,
  moveQuadEdge,
  outputSize,
  quadArea,
  resizeCrop,
  transformPoint,
  translateHomography,
} from "../src/geometry";

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
] as const;

describe("homography", () => {
  test("maps identical points without changing coordinates", () => {
    const homography = homographyFromPoints(square, square);
    expect(transformPoint(homography, { x: 25, y: 40 })).toEqual({ x: 25, y: 40 });
  });

  test("maps the four corners to a rectangle", () => {
    const source = [
      { x: 10, y: 20 },
      { x: 110, y: 10 },
      { x: 120, y: 90 },
      { x: 20, y: 100 },
    ] as const;
    const destination = square;
    const homography = homographyFromPoints(source, destination);

    source.forEach((point, index) => {
      const mapped = transformPoint(homography, point);
      expect(mapped.x).toBeCloseTo(destination[index]!.x, 8);
      expect(mapped.y).toBeCloseTo(destination[index]!.y, 8);
    });
  });

  test("inverse returns the original point", () => {
    const homography = homographyFromPoints(square, [
      { x: 5, y: 5 },
      { x: 205, y: 20 },
      { x: 190, y: 150 },
      { x: 10, y: 140 },
    ]);
    const inverse = invert3x3(homography);
    const point = { x: 40, y: 60 };
    const transformed = transformPoint(homography, point);
    const restored = transformPoint(inverse, transformed);
    expect(restored.x).toBeCloseTo(point.x, 8);
    expect(restored.y).toBeCloseTo(point.y, 8);
  });
});

describe("quadrilaterals", () => {
  test("computes area", () => {
    expect(quadArea(square)).toBe(10000);
  });

  test("accepts convex points", () => {
    expect(isConvexQuad(square)).toBe(true);
  });

  test("rejects a bow-tie quadrilateral", () => {
    expect(isConvexQuad([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
    ])).toBe(false);
  });
});

describe("editor interactions", () => {
  test("quad edge moves only its two neighboring points", () => {
    const quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as const;
    const moved = moveQuadEdge(quad, 0, 0.1, 0.2);
    expect(moved[0]).toEqual({ x: 0.1, y: 0.2 });
    expect(moved[1]).toEqual({ x: 1, y: 0.2 });
    expect(moved[2]).toEqual(quad[2]);
    expect(moved[3]).toEqual(quad[3]);
  });

  test("crop corner keeps an axis-aligned rectangle", () => {
    const crop = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as const;
    const moved = resizeCrop(crop, 2, { x: 1.4, y: 1.3 }, -0.5, 1.5);
    expect(moved[0]!.y).toBe(moved[1]!.y);
    expect(moved[2]!.y).toBe(moved[3]!.y);
    expect(moved[0]!.x).toBe(moved[3]!.x);
    expect(moved[1]!.x).toBe(moved[2]!.x);
  });

  test("crop edge stays inside image bounds and moves only its two endpoints", () => {
    const crop = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as const;
    const moved = moveCropEdge(crop, 0, -0.2);
    expect(moved[0]!.y).toBe(0);
    expect(moved[1]!.y).toBe(0);
    expect(moved[2]).toEqual(crop[2]);
    expect(moved[3]).toEqual(crop[3]);
  });

  test("homography translation shifts by the requested bounds", () => {
    const h = homographyFromPoints(square, square);
    const translated = translateHomography(h, 25, 40);
    expect(transformPoint(translated, { x: 0, y: 0 })).toEqual({ x: -25, y: -40 });
  });
});

describe("output size", () => {
  test("uses a 1600 pixel long side", () => {
    expect(outputSize(1, 1)).toEqual({ width: 1600, height: 1600 });
  });

  test("preserves a wide ratio", () => {
    expect(outputSize(16, 9)).toEqual({ width: 1600, height: 900 });
  });

  test("preserves a tall ratio", () => {
    expect(outputSize(9, 16)).toEqual({ width: 900, height: 1600 });
  });

  test("rejects invalid ratios", () => {
    expect(() => outputSize(0, 1)).toThrow();
    expect(() => outputSize(1, Number.NaN)).toThrow();
  });
});
