import type { Point, RectSize, ViewTransform } from "../types";

/** Zoom is expressed relative to the fit-to-window scale: 1 = whole image visible. */
export const MIN_RELATIVE_ZOOM = 1;
export const MAX_RELATIVE_ZOOM = 16;

/** Panning stops once this much of the image would leave the canvas. */
const PAN_MARGIN = 80;

/** Owns the dimensions, fit transform, and current view for one image canvas. */
export class Viewport {
  private _previewSize: RectSize = { width: 0, height: 0 };
  private _canvasSize: RectSize = { width: 0, height: 0 };
  private _fit: ViewTransform = { scale: 1, x: 0, y: 0 };
  private _view: ViewTransform = this._fit;

  constructor(previewSize: RectSize = this._previewSize, canvasSize: RectSize = this._canvasSize) {
    this.resize(previewSize, canvasSize);
  }

  get previewSize(): RectSize { return this._previewSize; }
  get canvasSize(): RectSize { return this._canvasSize; }
  get fit(): ViewTransform { return this._fit; }
  get view(): ViewTransform { return this._view; }

  resize(previewSize: RectSize, canvasSize: RectSize): ViewTransform {
    const previous = this._view;
    const previousFit = this._fit;
    const previousCanvasSize = this._canvasSize;
    this._previewSize = previewSize;
    this._canvasSize = canvasSize;
    this._fit = this.fitTransform();
    this._view = this.refit(previous, previousFit, previousCanvasSize);
    return this._view;
  }

  setView(view: ViewTransform): ViewTransform {
    this._view = this.clampView(view);
    return this._view;
  }

  reset(): ViewTransform {
    this._view = this._fit;
    return this._view;
  }

  relativeZoom(view = this._view): number {
    return this._fit.scale > 0 ? view.scale / this._fit.scale : 1;
  }

  isZoomed(view = this._view): boolean {
    return this.relativeZoom(view) > MIN_RELATIVE_ZOOM + 1e-9;
  }

  isMoved(view = this._view): boolean {
    return this.isZoomed(view)
      || Math.abs(view.x - this._fit.x) > 1e-9
      || Math.abs(view.y - this._fit.y) > 1e-9;
  }

  zoomAtPoint(anchor: Point, factor: number): ViewTransform {
    if (!Number.isFinite(factor) || factor <= 0) return this._view;
    const nextScale = Math.min(
      this._fit.scale * MAX_RELATIVE_ZOOM,
      Math.max(this._fit.scale * MIN_RELATIVE_ZOOM, this._view.scale * factor),
    );
    const ratio = this._view.scale > 0 ? nextScale / this._view.scale : 1;
    if (nextScale <= this._fit.scale * (1 + 1e-9)) {
      this._view = this._fit;
      return this._view;
    }
    return this.setView({
      scale: nextScale,
      x: anchor.x - (anchor.x - this._view.x) * ratio,
      y: anchor.y - (anchor.y - this._view.y) * ratio,
    });
  }

  zoomToRelative(target: number, anchor: Point): ViewTransform {
    return this.zoomAtPoint(anchor, target / this.relativeZoom());
  }

  panBy(dx: number, dy: number): ViewTransform {
    return this.setView({ ...this._view, x: this._view.x + dx, y: this._view.y + dy });
  }

  toScreen(point: Point, view = this._view): Point {
    return {
      x: view.x + point.x * this._previewSize.width * view.scale,
      y: view.y + point.y * this._previewSize.height * view.scale,
    };
  }

  toNormalized(point: Point, view = this._view): Point {
    if (this._previewSize.width <= 0 || this._previewSize.height <= 0 || view.scale <= 0) {
      return { x: 0, y: 0 };
    }
    return {
      x: (point.x - view.x) / (this._previewSize.width * view.scale),
      y: (point.y - view.y) / (this._previewSize.height * view.scale),
    };
  }

  private fitTransform(): ViewTransform {
    const { width, height } = this._previewSize;
    if (width <= 0 || height <= 0 || this._canvasSize.width <= 0 || this._canvasSize.height <= 0) {
      return { scale: 1, x: 0, y: 0 };
    }
    const scale = Math.min(this._canvasSize.width / width, this._canvasSize.height / height);
    return {
      scale,
      x: (this._canvasSize.width - width * scale) / 2,
      y: (this._canvasSize.height - height * scale) / 2,
    };
  }

  private clampView(view: ViewTransform): ViewTransform {
    const { width, height } = this._previewSize;
    const { width: viewportWidth, height: viewportHeight } = this._canvasSize;
    if (width <= 0 || height <= 0 || viewportWidth <= 0 || viewportHeight <= 0 || this._fit.scale <= 0) {
      return this._fit;
    }
    const scale = Math.min(
      this._fit.scale * MAX_RELATIVE_ZOOM,
      Math.max(this._fit.scale * MIN_RELATIVE_ZOOM, view.scale),
    );

    const clampAxis = (origin: number, imageSize: number, canvasExtent: number): number => {
      const min = PAN_MARGIN - imageSize;
      const max = canvasExtent - PAN_MARGIN;
      return min <= max ? Math.min(max, Math.max(min, origin)) : (canvasExtent - imageSize) / 2;
    };
    return {
      scale,
      x: clampAxis(view.x, width * scale, viewportWidth),
      y: clampAxis(view.y, height * scale, viewportHeight),
    };
  }

  private refit(previous: ViewTransform, previousFit: ViewTransform, previousSize: RectSize): ViewTransform {
    if (
      !this.isMovedFrom(previous, previousFit) ||
      previousSize.width <= 0 ||
      previousSize.height <= 0 ||
      this._previewSize.width <= 0 ||
      this._previewSize.height <= 0
    ) {
      return this._fit;
    }
    const center = this.toNormalized({ x: previousSize.width / 2, y: previousSize.height / 2 }, previous);
    const scale = this._fit.scale * (previousFit.scale > 0 ? previous.scale / previousFit.scale : 1);
    return this.clampView({
      scale,
      x: this._canvasSize.width / 2 - center.x * this._previewSize.width * scale,
      y: this._canvasSize.height / 2 - center.y * this._previewSize.height * scale,
    });
  }

  private isMovedFrom(view: ViewTransform, fit: ViewTransform): boolean {
    const relative = fit.scale > 0 ? view.scale / fit.scale : 1;
    return relative > MIN_RELATIVE_ZOOM + 1e-9
      || Math.abs(view.x - fit.x) > 1e-9
      || Math.abs(view.y - fit.y) > 1e-9;
  }
}

export function clampNormalized(point: Point): Point {
  return {
    x: Math.min(1, Math.max(0, point.x)),
    y: Math.min(1, Math.max(0, point.y)),
  };
}
