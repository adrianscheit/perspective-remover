import type { Point, Quad, Segment } from "./types";

export function quadArea(quad: Quad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const current = quad[i]!;
    const next = quad[(i + 1) % 4]!;
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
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
): ReadonlyArray<Segment> {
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
  const segments: Segment[] = [];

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
    segments.push({ start: first, end: second });
  }

  return segments;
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

export function createQuad(points: readonly Point[]): Quad {
  if (points.length !== 4) throw new Error("A quadrilateral requires exactly four points");
  return [points[0]!, points[1]!, points[2]!, points[3]!];
}
