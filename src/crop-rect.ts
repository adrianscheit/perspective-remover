import type { Bounds, Point, Quad, RectSize } from "./types";

/**
 * Normalized (0–1) crop frame. Corner indices follow the quad order:
 * 0 = top-left, 1 = top-right, 2 = bottom-right, 3 = bottom-left.
 * Edge indices follow 0 = top, 1 = right, 2 = bottom, 3 = left.
 */
export class CropRect {
  static readonly FULL = new CropRect(0, 0, 1, 1);

  constructor(
    readonly left: number,
    readonly top: number,
    readonly right: number,
    readonly bottom: number,
  ) {}

  static fromPhotoOutline(photoOutline: Quad, canvasSize: RectSize): CropRect {
    const [topLeft, topRight, bottomRight, bottomLeft] = photoOutline;
    const normalize = (point: Point): Point => ({
      x: point.x / canvasSize.width,
      y: point.y / canvasSize.height,
    });
    const tl = normalize(topLeft);
    const tr = normalize(topRight);
    const br = normalize(bottomRight);
    const bl = normalize(bottomLeft);

    return new CropRect(
      Math.max(tl.x, bl.x),
      Math.max(tl.y, tr.y),
      Math.min(tr.x, br.x),
      Math.min(br.y, bl.y),
    );
  }

  corner(index: number): Point | undefined {
    if (index === 0) return { x: this.left, y: this.top };
    if (index === 1) return { x: this.right, y: this.top };
    if (index === 2) return { x: this.right, y: this.bottom };
    if (index === 3) return { x: this.left, y: this.bottom };
    return undefined;
  }

  corners(): Quad {
    return [
      { x: this.left, y: this.top },
      { x: this.right, y: this.top },
      { x: this.right, y: this.bottom },
      { x: this.left, y: this.bottom },
    ];
  }

  resizedToCorner(index: number, point: Point): CropRect {
    const x = Math.min(1, Math.max(0, point.x));
    const y = Math.min(1, Math.max(0, point.y));
    if (index === 0) {
      return new CropRect(Math.min(x, this.right), Math.min(y, this.bottom), this.right, this.bottom);
    }
    if (index === 1) {
      return new CropRect(this.left, Math.min(y, this.bottom), Math.max(x, this.left), this.bottom);
    }
    if (index === 2) {
      return new CropRect(this.left, this.top, Math.max(x, this.left), Math.max(y, this.top));
    }
    return new CropRect(Math.min(x, this.right), this.top, this.right, Math.max(y, this.top));
  }

  movedEdge(edge: number, offset: number): CropRect {
    if (edge === 0) {
      return new CropRect(this.left, Math.min(this.bottom, Math.max(0, this.top + offset)), this.right, this.bottom);
    }
    if (edge === 1) {
      return new CropRect(this.left, this.top, Math.max(this.left, Math.min(1, this.right + offset)), this.bottom);
    }
    if (edge === 2) {
      return new CropRect(this.left, this.top, this.right, Math.max(this.top, Math.min(1, this.bottom + offset)));
    }
    return new CropRect(Math.min(this.right, Math.max(0, this.left + offset)), this.top, this.right, this.bottom);
  }

  toPixelBounds(canvasSize: RectSize): Bounds {
    return {
      left: Math.round(this.left * canvasSize.width),
      top: Math.round(this.top * canvasSize.height),
      right: Math.round(this.right * canvasSize.width),
      bottom: Math.round(this.bottom * canvasSize.height),
    };
  }
}
