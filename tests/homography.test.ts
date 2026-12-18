import { describe, expect, test } from "bun:test";
import { homographyFromPoints, invert3x3, transformPoint, translateHomography } from "../src/geometry";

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

  test("maps all four source corners to the destination corners", () => {
    const source = [
      { x: 10, y: 20 },
      { x: 110, y: 10 },
      { x: 120, y: 90 },
      { x: 20, y: 100 },
    ] as const;
    const homography = homographyFromPoints(source, square);

    source.forEach((point, index) => {
      const mapped = transformPoint(homography, point);
      expect(mapped.x).toBeCloseTo(square[index]!.x, 8);
      expect(mapped.y).toBeCloseTo(square[index]!.y, 8);
    });
  });

  test("inverse restores a transformed point", () => {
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

  test("translation shifts a homography by the requested offset", () => {
    const homography = homographyFromPoints(square, square);
    const translated = translateHomography(homography, 25, 40);
    expect(transformPoint(translated, { x: 0, y: 0 })).toEqual({ x: -25, y: -40 });
  });
});
