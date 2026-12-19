import type { Point, Quad, RectSize } from "./types";

export const MAX_OUTPUT_LONG_SIDE = 4096;

export function outputSize(
  widthUnits: number,
  heightUnits: number,
  maxLongSide = MAX_OUTPUT_LONG_SIDE,
): RectSize {
  if (!Number.isFinite(widthUnits) || !Number.isFinite(heightUnits) || widthUnits <= 0 || heightUnits <= 0) {
    throw new Error("Width and height must be positive numbers");
  }
  if (!Number.isFinite(maxLongSide) || maxLongSide <= 0) {
    throw new Error("Max long side must be a positive number");
  }
  const ratio = widthUnits / heightUnits;
  return sizeForRatio(ratio, maxLongSide);
}

export function selectionOutputSize(
  quad: Quad,
  ratio: number,
  maxLongSide = MAX_OUTPUT_LONG_SIDE,
): RectSize {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    throw new Error("Width and height must be positive numbers");
  }
  if (!Number.isFinite(maxLongSide) || maxLongSide <= 0) {
    throw new Error("Max long side must be a positive number");
  }
  if (quad.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    throw new Error("The selected corners must be finite points");
  }

  const horizontalSpan = Math.max(distance(quad[0], quad[1]), distance(quad[3], quad[2]));
  const verticalSpan = Math.max(distance(quad[0], quad[3]), distance(quad[1], quad[2]));
  const naturalLongSide = Math.max(horizontalSpan, verticalSpan);
  if (!Number.isFinite(naturalLongSide) || naturalLongSide <= 0) {
    throw new Error("The selected corners must form a clear convex area");
  }

  const longSide = Math.min(maxLongSide, Math.max(1, Math.round(naturalLongSide)));
  return sizeForRatio(ratio, longSide);
}

function sizeForRatio(ratio: number, longSide: number): RectSize {
  if (ratio >= 1) return { width: longSide, height: Math.max(1, Math.round(longSide / ratio)) };
  return { width: Math.max(1, Math.round(longSide * ratio)), height: longSide };
}

function distance(first: Point, second: Point): number {
  return Math.hypot(second.x - first.x, second.y - first.y);
}
