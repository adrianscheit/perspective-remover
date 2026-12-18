import { homographyFromPoints } from "./geometry";
import type { Point, Quad } from "./types";

type AspectRatioEstimator = (quad: Quad, imageWidth: number, imageHeight: number, userRatio?: number) => number;

const CENTERED_PINHOLE_STRATEGY = "centered-pinhole";
export const USER_PROVIDED_RATIO_STRATEGY = "user-provided";
const INFERENCE_ERROR = "Could not infer the rectangle ratio with the centered-camera model. Adjust the corners or use a less oblique view.";
const SQUARE: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const ASPECT_RATIO_STRATEGIES = {
  [CENTERED_PINHOLE_STRATEGY]: estimateWithCenteredPinhole,
  [USER_PROVIDED_RATIO_STRATEGY]: estimateUserProvidedRatio,
} satisfies Record<string, AspectRatioEstimator>;

export type AspectRatioStrategy = keyof typeof ASPECT_RATIO_STRATEGIES;
export const DEFAULT_ASPECT_RATIO_STRATEGY: AspectRatioStrategy = CENTERED_PINHOLE_STRATEGY;

export function estimateAspectRatio(
  quad: Quad,
  imageWidth: number,
  imageHeight: number,
  strategy: AspectRatioStrategy = DEFAULT_ASPECT_RATIO_STRATEGY,
  userRatio?: number,
): number {
  return ASPECT_RATIO_STRATEGIES[strategy](quad, imageWidth, imageHeight, userRatio);
}

export function isAspectRatioStrategy(value: string): value is AspectRatioStrategy {
  return Object.prototype.hasOwnProperty.call(ASPECT_RATIO_STRATEGIES, value);
}

function estimateUserProvidedRatio(
  _quad: Quad,
  _imageWidth: number,
  _imageHeight: number,
  userRatio?: number,
): number {
  if (!Number.isFinite(userRatio) || userRatio === undefined || userRatio <= 0) {
    throw new Error("Width-to-height ratio must be a positive number.");
  }
  return userRatio;
}

function estimateWithCenteredPinhole(quad: Quad, imageWidth: number, imageHeight: number): number {
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth <= 0 || imageHeight <= 0) {
    throw new Error("Image dimensions must be positive numbers");
  }
  if (quad.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    throw new Error("The selected corners must be finite points");
  }

  const imageScale = Math.max(imageWidth, imageHeight);
  const centeredQuad = quad.map((point) => ({
    x: (point.x - imageWidth / 2) / imageScale,
    y: (point.y - imageHeight / 2) / imageScale,
  })) as unknown as Quad;
  const horizontalVanishingPoint = intersectLines(
    lineThrough(centeredQuad[0], centeredQuad[1]),
    lineThrough(centeredQuad[3], centeredQuad[2]),
  );
  const verticalVanishingPoint = intersectLines(
    lineThrough(centeredQuad[1], centeredQuad[2]),
    lineThrough(centeredQuad[0], centeredQuad[3]),
  );

  const horizontalAtInfinity = isAtInfinity(horizontalVanishingPoint);
  const verticalAtInfinity = isAtInfinity(verticalVanishingPoint);
  if (horizontalAtInfinity && verticalAtInfinity) {
    return estimateAffineRectangleRatio(centeredQuad);
  }
  if (horizontalAtInfinity || verticalAtInfinity) {
    throw new Error(INFERENCE_ERROR);
  }

  const focalLengthSquared = -(
    horizontalVanishingPoint[0] * verticalVanishingPoint[0]
    + horizontalVanishingPoint[1] * verticalVanishingPoint[1]
  ) / (horizontalVanishingPoint[2] * verticalVanishingPoint[2]);
  if (!Number.isFinite(focalLengthSquared) || focalLengthSquared <= 0) {
    throw new Error(INFERENCE_ERROR);
  }

  const focalLength = Math.sqrt(focalLengthSquared);
  const planeToImage = homographyFromPoints(SQUARE, centeredQuad);
  const horizontalLength = Math.hypot(
    planeToImage[0][0]! / focalLength,
    planeToImage[1][0]! / focalLength,
    planeToImage[2][0]!,
  );
  const verticalLength = Math.hypot(
    planeToImage[0][1]! / focalLength,
    planeToImage[1][1]! / focalLength,
    planeToImage[2][1]!,
  );
  const ratio = horizontalLength / verticalLength;
  if (!Number.isFinite(ratio) || ratio <= 0) {
    throw new Error(INFERENCE_ERROR);
  }
  return ratio;
}

function lineThrough(first: Point, second: Point): readonly [number, number, number] {
  const a = first.y - second.y;
  const b = second.x - first.x;
  const c = first.x * second.y - second.x * first.y;
  const normalLength = Math.hypot(a, b);
  if (normalLength < 1e-12) {
    throw new Error("The selected corners must not overlap");
  }
  return [a / normalLength, b / normalLength, c / normalLength];
}

function intersectLines(
  first: readonly [number, number, number],
  second: readonly [number, number, number],
): readonly [number, number, number] {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0],
  ];
}

function isAtInfinity(point: readonly [number, number, number]): boolean {
  return Math.abs(point[2]) <= 1e-10 * Math.max(Math.hypot(point[0], point[1]), 1e-12);
}

function estimateAffineRectangleRatio(quad: Quad): number {
  const horizontal = {
    x: ((quad[1].x - quad[0].x) + (quad[2].x - quad[3].x)) / 2,
    y: ((quad[1].y - quad[0].y) + (quad[2].y - quad[3].y)) / 2,
  };
  const vertical = {
    x: ((quad[3].x - quad[0].x) + (quad[2].x - quad[1].x)) / 2,
    y: ((quad[3].y - quad[0].y) + (quad[2].y - quad[1].y)) / 2,
  };
  const horizontalLength = Math.hypot(horizontal.x, horizontal.y);
  const verticalLength = Math.hypot(vertical.x, vertical.y);
  const perpendicularity = (horizontal.x * vertical.x + horizontal.y * vertical.y)
    / (horizontalLength * verticalLength);

  if (
    !Number.isFinite(perpendicularity)
    || horizontalLength <= 0
    || verticalLength <= 0
    || Math.abs(perpendicularity) > 1e-6
  ) {
    throw new Error(INFERENCE_ERROR);
  }
  return horizontalLength / verticalLength;
}
