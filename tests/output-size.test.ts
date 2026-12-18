import { describe, expect, test } from "bun:test";
import { outputSize } from "../src/geometry";

describe("output size", () => {
  test("uses a square 1600 pixel output for a square ratio", () => {
    expect(outputSize(1, 1)).toEqual({ width: 1600, height: 1600 });
  });

  test("preserves a wide ratio", () => {
    expect(outputSize(16, 9)).toEqual({ width: 1600, height: 900 });
  });

  test("preserves a tall ratio", () => {
    expect(outputSize(9, 16)).toEqual({ width: 900, height: 1600 });
  });

  test("rejects a zero width", () => {
    expect(() => outputSize(0, 1)).toThrow();
  });

  test("rejects a non-finite height", () => {
    expect(() => outputSize(1, Number.NaN)).toThrow();
  });
});
