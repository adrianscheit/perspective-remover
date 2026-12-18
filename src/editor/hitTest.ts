import type { Point } from "../types";

export type HitKind = "quad-handle" | "crop-handle" | "quad-edge" | "crop-edge" | "pan" | "none";

export interface Hit {
  readonly kind: HitKind;
  readonly index: number;
}

export const NONE: Hit = { kind: "none", index: -1 };

export function pointToSegmentDistance(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
  );
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function nearestHandle(point: Point, display: readonly Point[], radius: number): number {
  let nearest = -1;
  let nearestDistance = radius;
  display.forEach((handle, index) => {
    const distance = Math.hypot(point.x - handle.x, point.y - handle.y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = index;
    }
  });
  return nearest;
}

function nearestEdge(point: Point, display: readonly Point[], radius: number): number {
  let nearest = -1;
  let nearestDistance = radius;
  for (let i = 0; i < display.length; i++) {
    const distance = pointToSegmentDistance(point, display[i]!, display[(i + 1) % display.length]!);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = i;
    }
  }
  return nearest;
}

/**
 * Priority matches the original editor: quad handles, then (once applied)
 * crop handles and crop edges, then quad edges.
 */
export function hitTest(
  point: Point,
  quadDisplay: readonly Point[],
  cropDisplay: readonly Point[] | null,
  handleRadius = 18,
  edgeRadius = 12,
): Hit {
  const quadHandle = nearestHandle(point, quadDisplay, handleRadius);
  if (quadHandle >= 0) return { kind: "quad-handle", index: quadHandle };

  if (cropDisplay) {
    const cropHandle = nearestHandle(point, cropDisplay, handleRadius);
    if (cropHandle >= 0) return { kind: "crop-handle", index: cropHandle };
    const cropEdge = nearestEdge(point, cropDisplay, edgeRadius);
    if (cropEdge >= 0) return { kind: "crop-edge", index: cropEdge };
  }

  const quadEdge = nearestEdge(point, quadDisplay, edgeRadius);
  if (quadEdge >= 0) return { kind: "quad-edge", index: quadEdge };
  return NONE;
}
