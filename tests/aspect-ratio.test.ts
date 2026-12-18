import { describe, expect, test } from "bun:test";
import {
  DEFAULT_ASPECT_RATIO_STRATEGY,
  estimateAspectRatio,
  USER_PROVIDED_RATIO_STRATEGY,
} from "../src/aspect-ratio";
import type { Quad } from "../src/types";

function projectRectangle(
  width: number,
  height: number,
  imageWidth: number,
  imageHeight: number,
  focalLength: number,
): Quad {
  const yaw = 0.42;
  const pitch = -0.31;
  const roll = 0.12;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const rotation = [
    [cr * cy, cr * sy * sp - sr * cp, cr * sy * cp + sr * sp],
    [sr * cy, sr * sy * sp + cr * cp, sr * sy * cp - cr * sp],
    [-sy, cy * sp, cy * cp],
  ];
  const translation = [0, 0, 8];
  const corners: readonly [number, number][] = [[0, 0], [width, 0], [width, height], [0, height]];

  return corners.map(([x, y]) => {
    const cameraPoint = rotation.map((row, index) => row[0]! * x + row[1]! * y + translation[index]!);
    return {
      x: imageWidth / 2 + focalLength * cameraPoint[0]! / cameraPoint[2]!,
      y: imageHeight / 2 + focalLength * cameraPoint[1]! / cameraPoint[2]!,
    };
  }) as unknown as Quad;
}

describe("aspect ratio estimation", () => {
  test("recovers a rectangle ratio from a perspective projection", () => {
    const quad = projectRectangle(4, 2, 2400, 1600, 1600);

    expect(estimateAspectRatio(quad, 2400, 1600)).toBeCloseTo(2, 8);
  });

  test("uses the registered centered-pinhole strategy by default", () => {
    const quad = projectRectangle(3, 2, 2000, 1500, 1400);

    expect(estimateAspectRatio(quad, 2000, 1500, DEFAULT_ASPECT_RATIO_STRATEGY)).toBeCloseTo(1.5, 8);
  });

  test("returns the manually provided ratio and rejects invalid values", () => {
    const quad = projectRectangle(3, 2, 2000, 1500, 1400);

    expect(estimateAspectRatio(quad, 2000, 1500, USER_PROVIDED_RATIO_STRATEGY, 2.5)).toBe(2.5);
    expect(() => estimateAspectRatio(quad, 2000, 1500, USER_PROVIDED_RATIO_STRATEGY, 0)).toThrow(/positive number/);
  });

  test("recovers the ratio of a front-facing rectangle", () => {
    const quad: Quad = [
      { x: 100, y: 200 },
      { x: 500, y: 200 },
      { x: 500, y: 400 },
      { x: 100, y: 400 },
    ];

    expect(estimateAspectRatio(quad, 800, 600)).toBeCloseTo(2, 8);
  });

  test("rejects geometry that cannot determine the ratio", () => {
    const quad: Quad = [
      { x: 10, y: 10 },
      { x: 90, y: 10 },
      { x: 80, y: 90 },
      { x: 10, y: 90 },
    ];

    expect(() => estimateAspectRatio(quad, 100, 100)).toThrow(/Could not infer the rectangle ratio/);
  });
});
