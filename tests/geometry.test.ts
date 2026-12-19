import { describe, expect, test } from "bun:test";
import {
  hatchUnderEdge,
  homographyFromPoints,
  invert3x3,
  isConvexQuad,
  moveCropEdge,
  moveQuadEdge,
  outputSize,
  quadArea,
  resizeCrop,
  transformPoint,
  translateHomography,
} from "../src/geometry";

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
] as const;

describe("homography", () => {
  test("maps identical points without changing coordinates", () => {
    const homography = homographyFromPoints(square, square);
    expect(transformPoint(homography, { x: 25, y: 40 })).toEqual({ x: 25, y: 40 });
  });

  test("maps the four corners to a rectangle", () => {
    const source = [
      { x: 10, y: 20 },
      { x: 110, y: 10 },
      { x: 120, y: 90 },
      { x: 20, y: 100 },
    ] as const;
    const destination = square;
    const homography = homographyFromPoints(source, destination);

    source.forEach((point, index) => {
      const mapped = transformPoint(homography, point);
      expect(mapped.x).toBeCloseTo(destination[index]!.x, 8);
      expect(mapped.y).toBeCloseTo(destination[index]!.y, 8);
    });
  });

  test("inverse returns the original point", () => {
    const homography = homographyFromPoints(square, [
      { x: 5, y: 5 },
      { x: 205, y: 20 },
      { x: 190, y: 150 },
      { x: 10, y: 140 },
    ]);
    const inverse = invert3x3(homography);
    const point = { x: 40, y: 60 };
    const transformed = transformPoint(homography, point);
    const restored = transformPoint(inverse, transformed);
    expect(restored.x).toBeCloseTo(point.x, 8);
    expect(restored.y).toBeCloseTo(point.y, 8);
  });
});

describe("quadrilaterals", () => {
  test("computes area", () => {
    expect(quadArea(square)).toBe(10000);
  });

  test("accepts convex points", () => {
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
});

describe("editor interactions", () => {
  test("quad edge moves only its two neighboring points", () => {
    const quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as const;
    const moved = moveQuadEdge(quad, 0, 0.1, 0.2);
    expect(moved[0]).toEqual({ x: 0.1, y: 0.2 });
    expect(moved[1]).toEqual({ x: 1, y: 0.2 });
    expect(moved[2]).toEqual(quad[2]);
    expect(moved[3]).toEqual(quad[3]);
  });

  test("crop corner keeps an axis-aligned rectangle", () => {
    const crop = { left: 0, top: 0, right: 1, bottom: 1 };
    const moved = resizeCrop(crop, 2, { x: 1.4, y: 1.3 });
    expect(moved).toEqual({ left: 0, top: 0, right: 1, bottom: 1 });
  });

  test("crop edge stays inside image bounds and moves only its two endpoints", () => {
    const crop = { left: 0, top: 0, right: 1, bottom: 1 };
    const moved = moveCropEdge(crop, 0, -0.2);
    expect(moved).toEqual({ left: 0, top: 0, right: 1, bottom: 1 });
  });

  test("homography translation shifts by the requested bounds", () => {
    const h = homographyFromPoints(square, square);
    const translated = translateHomography(h, 25, 40);
    expect(transformPoint(translated, { x: 0, y: 0 })).toEqual({ x: -25, y: -40 });
  });
});

describe("hatch under edge", () => {
  /** Local band coordinates (s along the edge, t along the outward normal). */
  function bandCoords(edgeStart: { x: number; y: number }, edgeEnd: { x: number; y: number }, normal: { x: number; y: number }, point: { x: number; y: number }) {
    const length = Math.hypot(edgeEnd.x - edgeStart.x, edgeEnd.y - edgeStart.y);
    const ux = (edgeEnd.x - edgeStart.x) / length;
    const uy = (edgeEnd.y - edgeStart.y) / length;
    const normalLength = Math.hypot(normal.x, normal.y);
    const vx = normal.x / normalLength;
    const vy = normal.y / normalLength;
    const px = point.x - edgeStart.x;
    const py = point.y - edgeStart.y;
    return { s: px * ux + py * uy, t: px * vx + py * vy, length };
  }

  test("hatches a horizontal edge under the line from start to end", () => {
    const start = { x: 100, y: 100 };
    const end = { x: 0, y: 100 };
    const normal = { x: 0, y: 1 };
    const segments = hatchUnderEdge(start, end, normal, 10, 8);

    expect(segments.length).toBeGreaterThan(0);
    for (const [from, to] of segments) {
      for (const point of [from, to]) {
        const { s, t } = bandCoords(start, end, normal, point);
        expect(t).toBeGreaterThanOrEqual(-1e-6);
        expect(t).toBeLessThanOrEqual(10 + 1e-6);
        expect(s).toBeGreaterThanOrEqual(-1e-6);
        expect(s).toBeLessThanOrEqual(100 + 1e-6);
        // Every segment endpoint lies on the band boundary.
        const onBoundary =
          Math.abs(t) < 1e-6 ||
          Math.abs(t - 10) < 1e-6 ||
          Math.abs(s) < 1e-6 ||
          Math.abs(s - 100) < 1e-6;
        expect(onBoundary).toBe(true);
      }
      // Segments run at 45° to the edge.
      expect(Math.abs(to.x - from.x)).toBeCloseTo(Math.abs(to.y - from.y), 6);
    }
  });

  test("respects the outward normal direction", () => {
    const start = { x: 0, y: 100 };
    const end = { x: 100, y: 100 };
    const segments = hatchUnderEdge(start, end, { x: 0, y: -1 }, 10, 8);

    expect(segments.length).toBeGreaterThan(0);
    for (const [from, to] of segments) {
      expect(from.y).toBeLessThanOrEqual(100 + 1e-6);
      expect(to.y).toBeLessThanOrEqual(100 + 1e-6);
      expect(from.y).toBeGreaterThanOrEqual(90 - 1e-6);
      expect(to.y).toBeGreaterThanOrEqual(90 - 1e-6);
    }
  });

  test("keeps 45° and perpendicular spacing on a tilted edge", () => {
    const start = { x: 10, y: 20 };
    const end = { x: 110, y: 40 };
    const normal = { x: -20, y: 100 };
    const depth = 12;
    const spacing = 9;
    const segments = hatchUnderEdge(start, end, normal, depth, spacing);

    expect(segments.length).toBeGreaterThan(0);
    const edgeLength = Math.hypot(100, 20);
    const edgeAngle = Math.atan2(20, 100);
    const normalLength = Math.hypot(normal.x, normal.y);
    const vx = normal.x / normalLength;
    const vy = normal.y / normalLength;
    const offsets: number[] = [];

    for (const [from, to] of segments) {
      const segmentAngle = Math.atan2(to.y - from.y, to.x - from.x);
      const delta = Math.abs(segmentAngle - edgeAngle);
      const acute = Math.min(delta, Math.PI - delta);
      expect(acute).toBeCloseTo(Math.PI / 4, 6);

      for (const point of [from, to]) {
        const { s, t } = bandCoords(start, end, normal, point);
        expect(t).toBeGreaterThanOrEqual(-1e-6);
        expect(t).toBeLessThanOrEqual(depth + 1e-6);
        expect(s).toBeGreaterThanOrEqual(-1e-6);
        expect(s).toBeLessThanOrEqual(edgeLength + 1e-6);
      }
      // s - t is constant along each 45° line and identifies the line.
      const fromCoords = bandCoords(start, end, normal, from);
      const toCoords = bandCoords(start, end, normal, to);
      expect(fromCoords.s - fromCoords.t).toBeCloseTo(toCoords.s - toCoords.t, 6);
      offsets.push(fromCoords.s - fromCoords.t);
    }

    offsets.sort((a, b) => a - b);
    for (let i = 1; i < offsets.length; i++) {
      expect((offsets[i]! - offsets[i - 1]!) / Math.SQRT2).toBeCloseTo(spacing, 6);
    }
    // Points of the band lie on the outward side of the edge.
    for (const [from] of segments) {
      expect((from.x - start.x) * vx + (from.y - start.y) * vy).toBeGreaterThanOrEqual(-1e-6);
    }
  });

  test("returns no segments for degenerate inputs", () => {
    expect(hatchUnderEdge({ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 0, y: 1 }, 10, 8)).toEqual([]);
    expect(hatchUnderEdge({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 0 }, 10, 8)).toEqual([]);
    expect(hatchUnderEdge({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 1 }, 0, 8)).toEqual([]);
    expect(hatchUnderEdge({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 1 }, 10, 0)).toEqual([]);
  });
});

describe("output size", () => {
  test("uses a 1600 pixel long side", () => {
    expect(outputSize(1, 1)).toEqual({ width: 1600, height: 1600 });
  });

  test("preserves a wide ratio", () => {
    expect(outputSize(16, 9)).toEqual({ width: 1600, height: 900 });
  });

  test("preserves a tall ratio", () => {
    expect(outputSize(9, 16)).toEqual({ width: 900, height: 1600 });
  });

  test("rejects invalid ratios", () => {
    expect(() => outputSize(0, 1)).toThrow();
    expect(() => outputSize(1, Number.NaN)).toThrow();
  });
});
