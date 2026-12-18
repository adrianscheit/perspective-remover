import type { Point, Quad, RectSize } from "./types";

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

export function resizeCrop(
  crop: Quad,
  corner: number,
  point: Point,
  minLimit: number,
  maxLimit: number,
  bounds?: { left: number; top: number; right: number; bottom: number },
): Quad {
  const left = Math.min(...crop.map((item) => item.x));
  const right = Math.max(...crop.map((item) => item.x));
  const top = Math.min(...crop.map((item) => item.y));
  const bottom = Math.max(...crop.map((item) => item.y));
  const x = bounds
    ? Math.min(bounds.right, Math.max(bounds.left, point.x))
    : Math.min(maxLimit, Math.max(minLimit, point.x));
  const y = bounds
    ? Math.min(bounds.bottom, Math.max(bounds.top, point.y))
    : Math.min(maxLimit, Math.max(minLimit, point.y));

  if (corner === 0) {
    const moved = { x: Math.min(x, right), y: Math.min(y, bottom) };
    return [moved, { x: right, y: moved.y }, { x: right, y: bottom }, { x: moved.x, y: bottom }] as unknown as Quad;
  }
  if (corner === 1) {
    const moved = { x: Math.max(x, left), y: Math.min(y, bottom) };
    return [{ x: left, y: moved.y }, moved, { x: moved.x, y: bottom }, { x: left, y: bottom }] as unknown as Quad;
  }
  if (corner === 2) {
    const moved = { x: Math.max(x, left), y: Math.max(y, top) };
    return [{ x: left, y: top }, { x: moved.x, y: top }, moved, { x: left, y: moved.y }] as unknown as Quad;
  }
  const moved = { x: Math.min(x, right), y: Math.max(y, top) };
  return [{ x: moved.x, y: top }, { x: right, y: top }, { x: right, y: moved.y }, moved] as unknown as Quad;
}

export function moveCropEdge(
  crop: Quad,
  edge: number,
  offset: number,
  bounds?: { left: number; top: number; right: number; bottom: number },
): Quad {
  const points = crop.map((item) => ({ ...item })) as Point[];
  const left = Math.min(...points.map((item) => item.x));
  const right = Math.max(...points.map((item) => item.x));
  const top = Math.min(...points.map((item) => item.y));
  const bottom = Math.max(...points.map((item) => item.y));
  const minLeft = bounds?.left ?? 0;
  const minTop = bounds?.top ?? 0;
  const maxRight = bounds?.right ?? 1;
  const maxBottom = bounds?.bottom ?? 1;

  if (edge === 0) {
    const y = Math.min(bottom, Math.max(minTop, top + offset));
    points[0] = { x: left, y }; points[1] = { x: right, y };
  } else if (edge === 1) {
    const x = Math.max(left, Math.min(maxRight, right + offset));
    points[1] = { x, y: top }; points[2] = { x, y: bottom };
  } else if (edge === 2) {
    const y = Math.max(top, Math.min(maxBottom, bottom + offset));
    points[2] = { x: right, y }; points[3] = { x: left, y };
  } else {
    const x = Math.min(right, Math.max(minLeft, left + offset));
    points[0] = { x, y: top }; points[3] = { x, y: bottom };
  }
  return points as unknown as Quad;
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
