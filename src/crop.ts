import type { Bounds } from "./types";

export interface PixelBounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Finds the largest axis-aligned rectangle containing only opaque pixels.
 * Coordinates are returned in source-pixel space.
 */
export function largestOpaqueRect(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  bounds: Bounds = { left: 0, top: 0, right: width, bottom: height },
): PixelBounds {
  if (width < 1 || height < 1) return { left: 0, top: 0, right: 0, bottom: 0 };

  const leftPixel = Math.max(0, Math.floor(bounds.left));
  const topPixel = Math.max(0, Math.floor(bounds.top));
  const rightPixel = Math.min(width, Math.ceil(bounds.right));
  const bottomPixel = Math.min(height, Math.ceil(bounds.bottom));
  const regionWidth = rightPixel - leftPixel;
  const regionHeight = bottomPixel - topPixel;
  if (regionWidth < 1 || regionHeight < 1) return { left: 0, top: 0, right: 0, bottom: 0 };

  const heights = new Int32Array(regionWidth);
  let best: PixelBounds & { area: number } = {
    left: leftPixel,
    top: topPixel,
    right: rightPixel,
    bottom: bottomPixel,
    area: 0,
  };

  for (let y = topPixel; y < bottomPixel; y++) {
    for (let x = leftPixel; x < rightPixel; x++) {
      const index = x - leftPixel;
      const alpha = pixels[(y * width + x) * 4 + 3] ?? 0;
      heights[index] = alpha > 0 ? (heights[index] ?? 0) + 1 : 0;
    }

    const stack: number[] = [];
    for (let x = 0; x <= regionWidth; x++) {
      const current = x < regionWidth ? heights[x]! : 0;
      while (stack.length > 0 && current < heights[stack[stack.length - 1]!]!) {
        const heightIndex = stack.pop()!;
        const barHeight = heights[heightIndex]!;
        const localLeft = stack.length === 0 ? 0 : stack[stack.length - 1]! + 1;
        const localRight = x - 1;
        const area = barHeight * (localRight - localLeft + 1);
        if (area > best.area) {
          best = {
            left: leftPixel + localLeft,
            top: y - barHeight + 1,
            right: leftPixel + localRight + 1,
            bottom: y + 1,
            area,
          };
        }
      }
      if (stack.length === 0 || current > heights[stack[stack.length - 1]!]!) {
        stack.push(x);
      } else if (current === 0 && heights[stack[stack.length - 1]!] === 0) {
        stack[stack.length - 1] = x;
      }
    }
  }

  if (best.area <= 0) {
    best = {
      left: leftPixel,
      top: topPixel,
      right: rightPixel,
      bottom: bottomPixel,
      area: regionWidth * regionHeight,
    };
  }

  return { left: best.left, top: best.top, right: best.right, bottom: best.bottom };
}
