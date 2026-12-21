import type { Point } from "./types";

export type HomographyMatrix = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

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

export class Homography {
  private constructor(private readonly matrix: HomographyMatrix) {}

  static fromPointPairs(from: readonly Point[], to: readonly Point[]): Homography {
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
    return new Homography([
      [solution[0]!, solution[1]!, solution[2]!],
      [solution[3]!, solution[4]!, solution[5]!],
      [solution[6]!, solution[7]!, 1],
    ]);
  }

  static fromMatrix(matrix: HomographyMatrix): Homography {
    return new Homography(matrix);
  }

  invert(): Homography {
    const [[a, b, c], [d, e, f], [g, h, i]] = this.matrix;
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    if (Math.abs(det) < 1e-12) throw new Error("Cannot transform a degenerate quadrilateral");

    const invDet = 1 / det;
    return new Homography([
      [(e * i - f * h) * invDet, (c * h - b * i) * invDet, (b * f - c * e) * invDet],
      [(f * g - d * i) * invDet, (a * i - c * g) * invDet, (c * d - a * f) * invDet],
      [(d * h - e * g) * invDet, (b * g - a * h) * invDet, (a * e - b * d) * invDet],
    ]);
  }

  translated(offsetX: number, offsetY: number): Homography {
    const [[a, b, c], [d, e, f], [g, h, i]] = this.matrix;
    return new Homography([
      [a - offsetX * g, b - offsetX * h, c - offsetX * i],
      [d - offsetY * g, e - offsetY * h, f - offsetY * i],
      [g, h, i],
    ]);
  }

  transform(point: Point): Point {
    const [[a, b, c], [d, e, f], [g, h, i]] = this.matrix;
    const denominator = g * point.x + h * point.y + i;
    if (Math.abs(denominator) < 1e-12) throw new Error("Point is outside the transform");
    return {
      x: (a * point.x + b * point.y + c) / denominator,
      y: (d * point.x + e * point.y + f) / denominator,
    };
  }

  get entries(): HomographyMatrix {
    return this.matrix;
  }
}
