import { moveCropEdge, moveQuadEdge, resizeCrop } from "../geometry";
import type { Point, Quad, ViewTransform } from "../types";
import { hitTest, NONE } from "./hitTest";
import { clampNormalized, Viewport } from "./viewport";

/** Everything the controller needs from the editor, without depending on the editor class. */
export interface InteractionHooks {
  quad(): Quad;
  crop(): Quad;
  quadDisplay(): Point[];
  cropDisplay(): Point[] | null;
  setQuad(quad: Quad): void;
  setCrop(crop: Quad): void;
  viewport(): Viewport;
  hasPreview(): boolean;
  cropBounds(): { left: number; top: number; right: number; bottom: number };
  viewChanged(): void;
  notifyChange(): void;
}

type Drag =
  | { readonly kind: "quad-handle"; readonly index: number }
  | { readonly kind: "crop-handle"; readonly index: number }
  | { readonly kind: "quad-edge"; readonly index: number; readonly start: Point; readonly origin: Quad }
  | { readonly kind: "crop-edge"; readonly index: number; readonly start: Point; readonly origin: Quad }
  | { readonly kind: "pan"; readonly start: Point; readonly origin: ViewTransform };

interface Pinch {
  centre: Point;
  distance: number;
}

const ZOOM_BUTTON_FACTOR = 1.3;
const DOUBLE_CLICK_ZOOM = 2.5;

export class InteractionController {
  private drag: Drag | null = null;
  private pinch: Pinch | null = null;
  private spaceHeld = false;
  private readonly pointers = new Map<number, Point>();
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly hooks: InteractionHooks,
  ) {
    canvas.addEventListener("pointerdown", (e) => this.pointerDown(e));
    canvas.addEventListener("pointermove", (e) => this.pointerMove(e));
    canvas.addEventListener("pointerup", (e) => this.pointerUp(e));
    canvas.addEventListener("pointercancel", (e) => this.pointerUp(e));
    canvas.addEventListener("wheel", (e) => this.wheel(e), { passive: false });
    canvas.addEventListener("dblclick", (e) => this.doubleClick(e));
    canvas.addEventListener("keydown", (e) => this.keyDown(e));
    canvas.addEventListener("keyup", (e) => this.keyUp(e));
  }

  get activeHandle(): number {
    return this.drag?.kind === "quad-handle" ? this.drag.index : -1;
  }

  get activeCropHandle(): number {
    return this.drag?.kind === "crop-handle" ? this.drag.index : -1;
  }

  /** Zooms by a factor around a screen point (viewport centre by default). */
  zoom(factor: number, anchor?: Point): void {
    if (!this.hooks.hasPreview()) return;
    const rect = this.canvas.getBoundingClientRect();
    this.hooks.viewport().zoomAtPoint(anchor ?? { x: rect.width / 2, y: rect.height / 2 }, factor);
    this.hooks.viewChanged();
  }

  zoomIn(): void { this.zoom(ZOOM_BUTTON_FACTOR); }
  zoomOut(): void { this.zoom(1 / ZOOM_BUTTON_FACTOR); }

  resetView(): boolean {
    if (!this.hooks.hasPreview()) return false;
    this.hooks.viewport().reset();
    this.hooks.viewChanged();
    return true;
  }

  private pointerPosition(event: { clientX: number; clientY: number }): Point {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private capture(pointerId: number): void {
    try { this.canvas.setPointerCapture(pointerId); } catch { /* already released */ }
  }

  private release(pointerId: number): void {
    if (this.canvas.hasPointerCapture?.(pointerId)) this.canvas.releasePointerCapture(pointerId);
  }

  private pointerDown(event: PointerEvent): void {
    if (!this.hooks.hasPreview()) return;
    const point = this.pointerPosition(event);
    this.pointers.set(event.pointerId, point);
    if (this.pointers.size === 2) {
      this.drag = null;
      this.pinch = this.currentPinch();
      this.capture(event.pointerId);
      return;
    }
    if (this.pointers.size > 2) return;
    if (event.button === 1 || this.spaceHeld) {
      this.drag = { kind: "pan", start: point, origin: this.hooks.viewport().view };
      this.capture(event.pointerId);
      this.canvas.style.cursor = "grabbing";
      event.preventDefault();
      return;
    }
    const hit = hitTest(point, this.hooks.quadDisplay(), this.hooks.cropDisplay());
    switch (hit.kind) {
      case "quad-handle":
        this.drag = { kind: "quad-handle", index: hit.index };
        this.capture(event.pointerId);
        this.moveQuadHandle(point, hit.index);
        break;
      case "crop-handle":
        this.drag = { kind: "crop-handle", index: hit.index };
        this.capture(event.pointerId);
        this.moveCropHandle(point, hit.index);
        break;
      case "quad-edge":
        this.drag = { kind: "quad-edge", index: hit.index, start: point, origin: this.hooks.quad() };
        this.capture(event.pointerId);
        break;
      case "crop-edge":
        this.drag = { kind: "crop-edge", index: hit.index, start: point, origin: this.hooks.crop() };
        this.capture(event.pointerId);
        break;
      case "none":
        this.drag = { kind: "pan", start: point, origin: this.hooks.viewport().view };
        this.capture(event.pointerId);
        this.canvas.style.cursor = "grabbing";
        break;
    }
  }

  private pointerMove(event: PointerEvent): void {
    const point = this.pointerPosition(event);
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point);
    if (this.pinch) { this.movePinch(); return; }
    if (!this.drag) { this.updateHoverCursor(point); return; }
    switch (this.drag.kind) {
      case "quad-handle": this.moveQuadHandle(point, this.drag.index); break;
      case "crop-handle": this.moveCropHandle(point, this.drag.index); break;
      case "quad-edge": {
        const d = this.screenDelta(point, this.drag.start);
        this.hooks.setQuad(moveQuadEdge(this.drag.origin, this.drag.index, d.x, d.y));
        break;
      }
      case "crop-edge": {
        const d = this.screenDelta(point, this.drag.start);
        const off = this.drag.index === 0 || this.drag.index === 2 ? d.y : d.x;
        this.hooks.setCrop(moveCropEdge(this.drag.origin, this.drag.index, off, this.hooks.cropBounds()));
        break;
      }
      case "pan":
        this.hooks.viewport().setView({
          ...this.drag.origin,
          x: this.drag.origin.x + point.x - this.drag.start.x,
          y: this.drag.origin.y + point.y - this.drag.start.y,
        });
        this.hooks.viewChanged();
        break;
    }
  }

  private pointerUp(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    this.release(event.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const was = this.drag !== null;
    this.drag = null;
    this.canvas.style.cursor = this.spaceHeld ? "grab" : "crosshair";
    if (was) this.hooks.notifyChange();
  }

  private wheel(event: WheelEvent): void {
    if (!this.hooks.hasPreview()) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const delta = event.deltaY * unit;
    if (delta === 0) return;
    const factor = Math.exp(-delta * 0.0015);
    this.hooks.viewport().zoomAtPoint(this.pointerPosition(event), factor);
    this.hooks.viewChanged();
  }

  private doubleClick(event: MouseEvent): void {
    if (!this.hooks.hasPreview() || this.drag) return;
    const rect = this.canvas.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const viewport = this.hooks.viewport();
    const target = viewport.relativeZoom() > 1.05 ? 1 : DOUBLE_CLICK_ZOOM;
    viewport.zoomToRelative(target, point);
    this.hooks.viewChanged();
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.key === " ") {
      this.spaceHeld = true;
      this.canvas.style.cursor = "grab";
      event.preventDefault();
      return;
    }
    if (!this.hooks.hasPreview()) return;
    switch (event.key) {
      case "+": case "=": this.zoomIn(); event.preventDefault(); return;
      case "-": case "_": this.zoomOut(); event.preventDefault(); return;
      case "0": this.resetView(); event.preventDefault(); return;
      default: return;
    }
  }

  private keyUp(event: KeyboardEvent): void {
    if (event.key !== " ") return;
    this.spaceHeld = false;
    if (!this.drag) this.canvas.style.cursor = "crosshair";
  }

  private currentPinch(): Pinch | null {
    const pts = [...this.pointers.values()];
    if (pts.length !== 2) return null;
    return {
      centre: { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 },
      distance: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y),
    };
  }

  private movePinch(): void {
    const next = this.currentPinch();
    if (!next || !this.pinch) return;
    const viewport = this.hooks.viewport();
    if (this.pinch.distance > 0) viewport.zoomAtPoint(next.centre, next.distance / this.pinch.distance);
    viewport.panBy(next.centre.x - this.pinch.centre.x, next.centre.y - this.pinch.centre.y);
    this.hooks.viewChanged();
    this.pinch = next;
  }

  private updateHoverCursor(point: Point): void {
    if (this.spaceHeld) { this.canvas.style.cursor = "grab"; return; }
    if (!this.hooks.hasPreview()) { this.canvas.style.cursor = "crosshair"; return; }
    const hit = hitTest(point, this.hooks.quadDisplay(), this.hooks.cropDisplay());
    this.canvas.style.cursor = hit.kind !== NONE.kind ? "move" : "grab";
  }

  private screenDelta(point: Point, start: Point): Point {
    const viewport = this.hooks.viewport();
    const size = viewport.previewSize;
    const scale = viewport.view.scale;
    if (size.width <= 0 || size.height <= 0 || scale <= 0) return { x: 0, y: 0 };
    return { x: (point.x - start.x) / (size.width * scale), y: (point.y - start.y) / (size.height * scale) };
  }

  private moveQuadHandle(point: Point, index: number): void {
    const n = clampNormalized(this.hooks.viewport().toNormalized(point));
    const pts = [...this.hooks.quad()] as Point[];
    pts[index] = n;
    this.hooks.setQuad(pts as unknown as Quad);
  }

  private moveCropHandle(point: Point, index: number): void {
    const n = this.hooks.viewport().toNormalized(point);
    const bounds = this.hooks.cropBounds();
    this.hooks.setCrop(resizeCrop(this.hooks.crop(), index, n, bounds.left, bounds.right, bounds));
  }
}

