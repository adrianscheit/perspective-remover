export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Quad = readonly [Point, Point, Point, Point];

export interface ImageLayout {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

export interface RectSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Maps preview pixels to CSS pixels on the canvas:
 * screen = view.x + previewPx * view.scale (likewise for y).
 * `scale` is the fit-to-canvas scale multiplied by the user's zoom.
 */
export interface ViewTransform {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

export interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
