import { describe, expect, test } from "bun:test";
import { largestOpaqueRect } from "../src/crop";

function rgbaMask(width: number, height: number, opaque: (x: number, y: number) => boolean): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      pixels[(y * width + x) * 4 + 3] = opaque(x, y) ? 255 : 0;
    }
  }
  return pixels;
}

describe("largestOpaqueRect", () => {
  test("returns the full bounds for a fully opaque image", () => {
    const pixels = rgbaMask(4, 3, () => true);
    expect(largestOpaqueRect(pixels, 4, 3)).toEqual({ left: 0, top: 0, right: 4, bottom: 3 });
  });

  test("returns the largest rectangle surrounded by transparent pixels", () => {
    const pixels = rgbaMask(5, 4, (x, y) => x > 0 && x < 4 && y > 0 && y < 3);
    expect(largestOpaqueRect(pixels, 5, 4)).toEqual({ left: 1, top: 1, right: 4, bottom: 3 });
  });

  test("does not extend the crop across a wide transparent margin", () => {
    const pixels = rgbaMask(8, 4, (x, y) => x >= 4 && x < 7 && y > 0 && y < 3);
    expect(largestOpaqueRect(pixels, 8, 4)).toEqual({ left: 4, top: 1, right: 7, bottom: 3 });
  });

  test("uses the searched bounds when no opaque pixels are present", () => {
    const pixels = rgbaMask(3, 2, () => false);
    expect(largestOpaqueRect(pixels, 3, 2)).toEqual({ left: 0, top: 0, right: 3, bottom: 2 });
  });

  test("limits the search to the supplied bounds", () => {
    const pixels = rgbaMask(5, 5, () => true);
    expect(largestOpaqueRect(pixels, 5, 5, { left: 1, top: 1, right: 4, bottom: 4 }))
      .toEqual({ left: 1, top: 1, right: 4, bottom: 4 });
  });
});
