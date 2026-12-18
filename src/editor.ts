import { drawEditor } from "./editor/render";
import { InteractionController, type InteractionHooks } from "./editor/interactions";
import { Viewport } from "./editor/viewport";
import type { Quad } from "./types";

const FULL_CROP: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export interface ZoomChange {
  readonly relative: number;
  readonly zoomed: boolean;
}

export type EditorStage = "points" | "crop";

/**
 * Editor state + canvas backing store. Rendering lives in `editor/render.ts`,
 * pointer/keyboard handling in `editor/interactions.ts`, and all
 * coordinate maths in `editor/viewport.ts` — this class only wires them up
 * and keeps the public API used by `app.ts`.
 */
export class QuadEditor {
  readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly interactions: InteractionController;
  private image: HTMLImageElement | null = null;
  private preview: CanvasImageSource | null = null;
  private readonly viewport = new Viewport();
  private applied = false;
  private normalized: Quad;
  private crop: Quad = FULL_CROP;
  private stage: EditorStage = "points";
  private transformedImageBounds = { left: 0, top: 0, right: 1, bottom: 1 };

  constructor(
    canvas: HTMLCanvasElement,
    initial: Quad,
    private readonly onChange: () => void,
    private readonly onZoomChange?: (zoom: ZoomChange) => void,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context unavailable");
    this.context = context;
    this.normalized = initial;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "Photo editor canvas. The orange quadrilateral marks a flat surface. Scroll to zoom; drag empty space to pan at any zoom level.");
    this.interactions = new InteractionController(canvas, this.hooks());
    window.addEventListener("resize", () => this.resize());
  }


  setImage(image: HTMLImageElement): void {
    this.image = image;
    this.preview = image;
    this.applied = false;
    this.crop = FULL_CROP;
    this.transformedImageBounds = { left: 0, top: 0, right: 1, bottom: 1 };
    this.viewport.reset();
    this.resize({ width: image.naturalWidth, height: image.naturalHeight });
  }

  setAppliedPreview(canvas: HTMLCanvasElement, selectedQuad: Quad): void {
    this.preview = canvas;
    this.applied = true;
    this.normalized = selectedQuad.map((point) => ({
      x: point.x / canvas.width,
      y: point.y / canvas.height,
    })) as unknown as Quad;
    this.transformedImageBounds = { left: 0, top: 0, right: 1, bottom: 1 };
    this.crop = FULL_CROP;
    this.viewport.reset();
    this.resize({ width: canvas.width, height: canvas.height });
  }

  setQuad(quad: Quad): void {
    this.normalized = quad;
    this.draw();
  }

  getPreviewSource(): HTMLImageElement | HTMLCanvasElement | null {
    if (!this.preview) return null;
    return this.preview as HTMLImageElement | HTMLCanvasElement;
  }

  getQuadInImagePixels(): Quad {
    return this.normalized.map((point) => this.viewport.toScreen(point)) as unknown as Quad;
  }

  toNaturalQuad(): Quad {
    if (!this.image) throw new Error("No source image loaded");
    return this.normalized.map((point) => ({
      x: point.x * this.viewport.previewSize.width,
      y: point.y * this.viewport.previewSize.height,
    })) as unknown as Quad;
  }

  getImage(): HTMLImageElement | null {
    return this.image;
  }

  isApplied(): boolean {
    return this.applied;
  }

  resize(previewSize = this.viewport.previewSize): void {
    const rect = this.canvas.getBoundingClientRect();
    const size = { width: rect.width, height: rect.height };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewport.resize(previewSize, size);
    this.draw();
  }

  private hooks(): InteractionHooks {
    return {
      quad: () => this.normalized,
      crop: () => this.crop,
      quadDisplay: () => this.stage === "points"
        ? this.normalized.map((p) => this.viewport.toScreen(p))
        : [],
      cropDisplay: () => this.stage === "crop" && this.applied
        ? this.crop.map((p) => this.viewport.toScreen(p))
        : null,
      setQuad: (quad) => { this.normalized = quad; this.draw(); },
      setCrop: (crop) => { this.crop = crop; this.draw(); },
      viewport: () => this.viewport,
      hasPreview: () => this.preview !== null,
      cropBounds: () => this.transformedImageBounds,
      viewChanged: () => { this.draw(); this.emitZoom(); },
      notifyChange: () => this.onChange(),
    };
  }

  // ---- Zoom API (toolbar buttons) ----

  zoomIn(): void { this.interactions.zoomIn(); }
  zoomOut(): void { this.interactions.zoomOut(); }
  resetView(): void { this.interactions.resetView(); }

  getRelativeZoom(): number {
    return this.viewport.relativeZoom();
  }

  private emitZoom(): void {
    const relative = this.getRelativeZoom();
    this.onZoomChange?.({ relative, zoomed: this.viewport.isMoved() });
  }

  getCropBounds(): { left: number; top: number; right: number; bottom: number } {
    const xs = this.crop.map((p) => p.x);
    const ys = this.crop.map((p) => p.y);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }

  draw(): void {
    if (!this.preview) {
      this.context.clearRect(0, 0, this.viewport.size.width, this.viewport.size.height);
      return;
    }
    drawEditor(this.context, {
      preview: this.preview,
      viewportState: this.viewport,
      quad: this.normalized,
      crop: this.crop,
      applied: this.applied,
      activeHandle: this.interactions.activeHandle,
      activeCropHandle: this.interactions.activeCropHandle,
      stage: this.stage,
    });
  }

  setStage(stage: EditorStage): void {
    this.stage = stage;
    this.draw();
  }

  setCrop(quad: Quad): void {
    const bounds = this.transformedImageBounds;
    const xs = quad.map((point) => Math.min(bounds.right, Math.max(bounds.left, point.x)));
    const ys = quad.map((point) => Math.min(bounds.bottom, Math.max(bounds.top, point.y)));
    this.crop = [
      { x: Math.min(...xs), y: Math.min(...ys) },
      { x: Math.max(...xs), y: Math.min(...ys) },
      { x: Math.max(...xs), y: Math.max(...ys) },
      { x: Math.min(...xs), y: Math.max(...ys) },
    ];
    this.draw();
  }

  getTransformedImageBounds(): { left: number; top: number; right: number; bottom: number } {
    return { ...this.transformedImageBounds };
  }
}
