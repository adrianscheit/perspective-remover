import type { Bounds, Point, Quad, RectSize } from "./types";

export type Homography = readonly [readonly number[], readonly number[], readonly number[]];

export function invert3x3(matrix: Homography): Homography {
  const a = matrix[0]![0]!;
  const b = matrix[0]![1]!;
  const c = matrix[0]![2]!;
  const d = matrix[1]![0]!;
  const e = matrix[1]![1]!;
  const f = matrix[1]![2]!;
  const g = matrix[2]![0]!;
  const h = matrix[2]![1]!;
  const i = matrix[2]![2]!;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) throw new Error("Cannot transform a degenerate quadrilateral");

  const invDet = 1 / det;
  return [
    [(e * i - f * h) * invDet, (c * h - b * i) * invDet, (b * f - c * e) * invDet],
    [(f * g - d * i) * invDet, (a * i - c * g) * invDet, (c * d - a * f) * invDet],
    [(d * h - e * g) * invDet, (b * g - a * h) * invDet, (a * e - b * d) * invDet],
  ];
}

function solve(matrix: number[][], vector: number[]): number[] {
  const n = vector.length;
  const augmented = matrix.map((row, index) => [...row, vector[index]!]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(augmented[row]![col]!) > Math.abs(augmented[pivot]![col]!)) pivot = row;
    }
    if (Math.abs(augmented[pivot]![col]!) < 1e-12) throw new Error("Quadrilateral is degenerate");
    [augmented[col], augmented[pivot]] = [augmented[pivot]!, augmented[col]!];

    const divisor = augmented[col]![col]!;
    for (let j = col; j <= n; j++) augmented[col]![j]! /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = augmented[row]![col]!;
      for (let j = col; j <= n; j++) augmented[row]![j]! -= factor * augmented[col]![j]!;
    }
  }
  return augmented.map((row) => row[n]!);
}

export function homographyFromPoints(from: readonly Point[], to: readonly Point[]): Homography {
  if (from.length !== 4 || to.length !== 4) throw new Error("A homography requires four point pairs");
  const a: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const source = from[i]!;
    const target = to[i]!;
    a.push([source.x, source.y, 1, 0, 0, 0, -target.x * source.x, -target.x * source.y]);
    b.push(target.x);
    a.push([0, 0, 0, source.x, source.y, 1, -target.y * source.x, -target.y * source.y]);
    b.push(target.y);
  }

  const solution = solve(a, b);
  return [
    [solution[0]!, solution[1]!, solution[2]!],
    [solution[3]!, solution[4]!, solution[5]!],
    [solution[6]!, solution[7]!, 1],
  ];
}

export function transformPoint(h: Homography, point: Point): Point {
  const denominator = h[2][0]! * point.x + h[2][1]! * point.y + h[2][2]!;
  if (Math.abs(denominator) < 1e-12) throw new Error("Point is outside the transform");
  return {
    x: (h[0][0]! * point.x + h[0][1]! * point.y + h[0][2]!) / denominator,
    y: (h[1][0]! * point.x + h[1][1]! * point.y + h[1][2]!) / denominator,
  };
}

export function quadArea(quad: Quad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const current = quad[i]!;
    const next = quad[(i + 1) % 4]!;
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

export function translateHomography(h: Homography, offsetX: number, offsetY: number): Homography {
  return [
    [
      h[0][0]! - offsetX * h[2][0]!,
      h[0][1]! - offsetX * h[2][1]!,
      h[0][2]! - offsetX * h[2][2]!,
    ],
    [
      h[1][0]! - offsetY * h[2][0]!,
      h[1][1]! - offsetY * h[2][1]!,
      h[1][2]! - offsetY * h[2][2]!,
    ],
    h[2],
  ];
}

export function moveQuadEdge(quad: Quad, edge: number, dx: number, dy: number): Quad {
  const points = quad.map((point) => ({ ...point })) as Point[];
  const first = (edge + 4) % 4;
  const second = (edge + 1) % 4;
  for (const index of [first, second]) {
    const origin = quad[index]!;
    points[index] = {
      x: Math.min(1, Math.max(0, origin.x + dx)),
      y: Math.min(1, Math.max(0, origin.y + dy)),
    };
  }
  return points as unknown as Quad;
}

export function boundsCorners(bounds: Bounds): Quad {
  return [
    { x: bounds.left, y: bounds.top },
    { x: bounds.right, y: bounds.top },
    { x: bounds.right, y: bounds.bottom },
    { x: bounds.left, y: bounds.bottom },
  ];
}

/** Resizes an axis-aligned crop rectangle by dragging one corner. */
export function resizeCrop(
  crop: Bounds,
  corner: number,
  point: Point,
): Bounds {
  const x = Math.min(1, Math.max(0, point.x));
  const y = Math.min(1, Math.max(0, point.y));
  if (corner === 0) {
    return { left: Math.min(x, crop.right), top: Math.min(y, crop.bottom), right: crop.right, bottom: crop.bottom };
  }
  if (corner === 1) {
    return { left: crop.left, top: Math.min(y, crop.bottom), right: Math.max(x, crop.left), bottom: crop.bottom };
  }
  if (corner === 2) {
    return { left: crop.left, top: crop.top, right: Math.max(x, crop.left), bottom: Math.max(y, crop.top) };
  }
  return { left: Math.min(x, crop.right), top: crop.top, right: crop.right, bottom: Math.max(y, crop.top) };
}

/** Moves one edge of an axis-aligned crop rectangle by an offset in normalized space. */
export function moveCropEdge(
  crop: Bounds,
  edge: number,
  offset: number,
): Bounds {
  if (edge === 0) {
    return { ...crop, top: Math.min(crop.bottom, Math.max(0, crop.top + offset)) };
  }
  if (edge === 1) {
    return { ...crop, right: Math.max(crop.left, Math.min(1, crop.right + offset)) };
  }
  if (edge === 2) {
    return { ...crop, bottom: Math.max(crop.top, Math.min(1, crop.bottom + offset)) };
  }
  return { ...crop, left: Math.min(crop.right, Math.max(0, crop.left + offset)) };
}

/**
 * Returns segments that hatch a band below an edge with 45° lines.
 * The band spans `start`..`end` and extends from the edge along `normal` by `depth`.
 * `normal` should point away from the quad interior so the hatch sits under the edge.
 * Lines are spaced by `spacing` (perpendicular distance between neighbors).
 */
export function hatchUnderEdge(
  start: Point,
  end: Point,
  normal: Point,
  depth: number,
  spacing: number,
): ReadonlyArray<readonly [Point, Point]> {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const normalLength = Math.hypot(normal.x, normal.y);
  if (length < 1e-9 || normalLength < 1e-9 || depth <= 0 || spacing <= 0) return [];

  const ux = dx / length;
  const uy = dy / length;
  const vx = normal.x / normalLength;
  const vy = normal.y / normalLength;

  const toPoint = (s: number, t: number): Point => ({
    x: start.x + ux * s + vx * t,
    y: start.y + uy * s + vy * t,
  });

  // Lines at 45° to the edge follow s - t = const, so perpendicular spacing is deltaC / sqrt(2).
  const step = spacing * Math.SQRT2;
  const eps = 1e-9;
  const segments: Array<readonly [Point, Point]> = [];

  for (let c = -depth + step / 2; c < length; c += step) {
    const hits: Array<{ s: number; t: number }> = [];
    const addHit = (s: number, t: number) => {
      if (s < -eps || s > length + eps || t < -eps || t > depth + eps) return;
      if (hits.some((hit) => Math.hypot(hit.s - s, hit.t - t) < 1e-6)) return;
      hits.push({ s, t });
    };
    addHit(c, 0); // base edge
    addHit(c + depth, depth); // outer edge of the band
    addHit(0, -c); // left side of the band
    addHit(length, length - c); // right side of the band
    if (hits.length !== 2) continue;

    const first = toPoint(hits[0]!.s, hits[0]!.t);
    const second = toPoint(hits[1]!.s, hits[1]!.t);
    if (Math.hypot(second.x - first.x, second.y - first.y) < 1e-6) continue;
    segments.push([first, second]);
  }

  return segments;
}

export function quadBounds(quad: Quad): { minX: number; minY: number; maxX: number; maxY: number } {
  const xs = quad.map((point) => point.x);
  const ys = quad.map((point) => point.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export function isConvexQuad(quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!;
    const b = quad[(i + 1) % 4]!;
    const c = quad[(i + 2) % 4]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) > 1e-8) {
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
  }
  return true;
}

export function outputSize(widthUnits: number, heightUnits: number): RectSize {
  if (!Number.isFinite(widthUnits) || !Number.isFinite(heightUnits) || widthUnits <= 0 || heightUnits <= 0) {
    throw new Error("Width and height must be positive numbers");
  }
  const ratio = widthUnits / heightUnits;
  const longSide = 1600;
  if (ratio >= 1) return { width: longSide, height: Math.max(1, Math.round(longSide / ratio)) };
  return { width: Math.max(1, Math.round(longSide * ratio)), height: longSide };
}

export function createQuad(points: readonly Point[]): Quad {
  if (points.length !== 4) throw new Error("A quadrilateral requires exactly four points");
  return [points[0]!, points[1]!, points[2]!, points[3]!];
}
