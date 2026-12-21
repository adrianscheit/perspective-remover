import { describe, expect, test } from "bun:test";
import { Homography } from "../src/homography";

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
] as const;

describe("homography", () => {
  test("maps identical points without changing coordinates", () => {
    const homography = Homography.fromPointPairs(square, square);
    expect(homography.transform({ x: 25, y: 40 })).toEqual({ x: 25, y: 40 });
  });

  test("maps all four source corners to the destination corners", () => {
    const source = [
      { x: 10, y: 20 },
      { x: 110, y: 10 },
      { x: 120, y: 90 },
      { x: 20, y: 100 },
    ] as const;
    const homography = Homography.fromPointPairs(source, square);

    source.forEach((point, index) => {
      const mapped = homography.transform(point);
      expect(mapped.x).toBeCloseTo(square[index]!.x, 8);
      expect(mapped.y).toBeCloseTo(square[index]!.y, 8);
    });
  });

  test("inverse restores a transformed point", () => {
    const homography = Homography.fromPointPairs(square, [
      { x: 5, y: 5 },
      { x: 205, y: 20 },
      { x: 190, y: 150 },
      { x: 10, y: 140 },
    ]);
    const point = { x: 40, y: 60 };
    const transformed = homography.transform(point);
    const restored = homography.invert().transform(transformed);
    expect(restored.x).toBeCloseTo(point.x, 8);
    expect(restored.y).toBeCloseTo(point.y, 8);
  });

  test("translation shifts a homography by the requested offset", () => {
    const homography = Homography.fromPointPairs(square, square);
    const translated = homography.translated(25, 40);
    expect(translated.transform({ x: 0, y: 0 })).toEqual({ x: -25, y: -40 });
  });

  test("rejects a singular matrix inversion", () => {
    const singular = Homography.fromMatrix([
      [1, 0, 0],
      [0, 1, 0],
      [1, 0, 0],
    ]);
    expect(() => singular.invert()).toThrow(/degenerate/);
  });

  test("requires four point pairs", () => {
    expect(() => Homography.fromPointPairs(square.slice(0, 3), square)).toThrow(/four point pairs/);
  });
});
