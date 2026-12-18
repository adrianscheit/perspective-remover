import { describe, expect, test } from "bun:test";
import { isConvexQuad, quadArea } from "../src/geometry";

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
] as const;

describe("quadrilaterals", () => {
  test("computes a square area", () => {
    expect(quadArea(square)).toBe(10000);
  });

  test("accepts a convex quadrilateral", () => {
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

  test("rejects a reversed winding when crosses occur", () => {
    expect(isConvexQuad([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
    ])).toBe(false);
  });
});
