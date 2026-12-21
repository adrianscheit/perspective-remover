import {
  createQuad,
  homographyFromPoints,
  invert3x3,
  translateHomography,
  transformPoint,
  type Homography,
} from "./geometry";
import type { Point, Quad, RectSize } from "./types";

export interface WarpLimits {
  readonly maxDimension: number;
  readonly maxPixels: number;
}

export const DEFAULT_WARP_LIMITS: WarpLimits = {
  maxDimension: 16000,
  maxPixels: 33_554_432,
};

export interface FittedWarpLayout {
  readonly destinationSize: RectSize;
  readonly warpLayout: WarpLayout;
}

const DEGENERATE_SELECTION_ERROR = "The selected area is too close to degenerate. Adjust the corners.";

export class WarpLayout {
  private readonly _canvasSize: RectSize;
  private readonly _destinationToSource: Homography;
  private readonly _photoOutline: Quad;

  constructor(
    readonly sourceQuad: Quad,
    readonly sourceSize: RectSize,
    readonly destinationSize: RectSize,
  ) {
    const destinationQuad: Quad = [
      { x: 0, y: 0 },
      { x: destinationSize.width, y: 0 },
      { x: destinationSize.width, y: destinationSize.height },
      { x: 0, y: destinationSize.height },
    ];
    const sourceToDestination = homographyFromPoints(sourceQuad, destinationQuad);

    const sourceCorners: readonly Point[] = [
      { x: 0, y: 0 },
      { x: sourceSize.width, y: 0 },
      { x: sourceSize.width, y: sourceSize.height },
      { x: 0, y: sourceSize.height },
    ];
    const transformedCorners = sourceCorners.map((point) => transformPoint(sourceToDestination, point));
    const minX = Math.min(...transformedCorners.map((point) => point.x));
    const minY = Math.min(...transformedCorners.map((point) => point.y));
    const maxX = Math.max(...transformedCorners.map((point) => point.x));
    const maxY = Math.max(...transformedCorners.map((point) => point.y));

    // Translate so the transformed photo starts at the canvas origin.
    const shiftedSourceToDestination = translateHomography(sourceToDestination, minX, minY);
    const shiftQuad = (points: readonly Point[]): Quad =>
      createQuad(points.map((point) => ({ x: point.x - minX, y: point.y - minY })));

    this._canvasSize = {
      width: Math.max(1, Math.ceil(maxX - minX)),
      height: Math.max(1, Math.ceil(maxY - minY)),
    };
    this._destinationToSource = invert3x3(shiftedSourceToDestination);
    this._photoOutline = shiftQuad(transformedCorners);
  }

  get canvasSize(): RectSize { return this._canvasSize; }
  get destinationToSource(): Homography { return this._destinationToSource; }
  get photoOutline(): Quad { return this._photoOutline; }

  static fit(
    sourceQuad: Quad,
    sourceSize: RectSize,
    desiredSize: RectSize,
    limits: WarpLimits = DEFAULT_WARP_LIMITS,
  ): FittedWarpLayout {
    let destinationSize = desiredSize;
    let layout = new WarpLayout(sourceQuad, sourceSize, destinationSize);

    for (let attempt = 0; attempt < 8; attempt++) {
      const { width, height } = layout.canvasSize;
      const withinDimensions = width <= limits.maxDimension && height <= limits.maxDimension;
      const withinPixels = width * height <= limits.maxPixels;
      if (withinDimensions && withinPixels) {
        return { destinationSize, warpLayout: layout };
      }

      const dimensionScale = Math.min(limits.maxDimension / width, limits.maxDimension / height);
      const pixelScale = Math.sqrt(limits.maxPixels / (width * height));
      const scale = Math.min(dimensionScale, pixelScale);
      if (!Number.isFinite(scale) || scale <= 0) {
        throw new Error(DEGENERATE_SELECTION_ERROR);
      }

      const nextSize = {
        width: Math.max(1, Math.floor(destinationSize.width * scale)),
        height: Math.max(1, Math.floor(destinationSize.height * scale)),
      };
      if (nextSize.width === destinationSize.width && nextSize.height === destinationSize.height) {
        break;
      }
      destinationSize = nextSize;
      layout = new WarpLayout(sourceQuad, sourceSize, destinationSize);
    }

    throw new Error(DEGENERATE_SELECTION_ERROR);
  }
}
