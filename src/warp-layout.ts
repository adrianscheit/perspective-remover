import {
  createQuad,
  homographyFromPoints,
  invert3x3,
  translateHomography,
  transformPoint,
  type Homography,
} from "./geometry";
import type { Point, Quad, RectSize } from "./types";

export interface WarpLayout {
  readonly canvasSize: RectSize;
  readonly destinationToSource: Homography;
  readonly imageQuad: Quad;
}

export function computeWarpLayout(
  sourceQuad: Quad,
  sourceSize: RectSize,
  destinationSize: RectSize,
): WarpLayout {
  const destinationQuad: Quad = [
    { x: 0, y: 0 },
    { x: destinationSize.width, y: 0 },
    { x: destinationSize.width, y: destinationSize.height },
    { x: 0, y: destinationSize.height },
  ];
  const sourceToDestination = homographyFromPoints(sourceQuad, destinationQuad);

  const sourceBounds: readonly Point[] = [
    { x: 0, y: 0 },
    { x: sourceSize.width, y: 0 },
    { x: sourceSize.width, y: sourceSize.height },
    { x: 0, y: sourceSize.height },
  ];
  const transformedBounds = sourceBounds.map((point) => transformPoint(sourceToDestination, point));
  const minX = Math.min(...transformedBounds.map((point) => point.x));
  const minY = Math.min(...transformedBounds.map((point) => point.y));
  const maxX = Math.max(...transformedBounds.map((point) => point.x));
  const maxY = Math.max(...transformedBounds.map((point) => point.y));

  // Translate so the transformed photo starts at the canvas origin.
  const shiftedSourceToDestination = translateHomography(sourceToDestination, minX, minY);
  const shiftQuad = (points: readonly Point[]): Quad =>
    createQuad(points.map((point) => ({ x: point.x - minX, y: point.y - minY })));

  return {
    canvasSize: {
      width: Math.max(1, Math.ceil(maxX - minX)),
      height: Math.max(1, Math.ceil(maxY - minY)),
    },
    destinationToSource: invert3x3(shiftedSourceToDestination),
    imageQuad: shiftQuad(transformedBounds),
  };
}
