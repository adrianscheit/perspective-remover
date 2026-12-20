import { drawEditor } from "./editor/render";
import { InteractionController, type InteractionHooks } from "./editor/interactions";
import { boundsCorners } from "./geometry";
import { Viewport } from "./editor/viewport";
import type { Bounds, Quad } from "./types";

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
  private crop: Bounds = { left: 0, top: 0, right: 1, bottom: 1 };
  private stage: EditorStage = "points";

  constructor(
    canvas: HTMLCanvasElement,
    initial: Quad,
    private readonly onChange: () => void,
    private readonly onZoomChange?: (zoom: ZoomChange) => void,
    private readonly onAnnounce?: (message: string) => void,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context unavailable");
    this.context = context;
    this.normalized = initial;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      "aria-label",
      "Photo editor canvas. Press 1 to 4 to select a corner, use the arrow keys to move it and Escape to deselect. Scroll to zoom; drag empty space to pan at any zoom level.",
    );
    this.interactions = new InteractionController(canvas, this.hooks());
    window.addEventListener("resize", () => this.resize());
  }

  setImage(image: HTMLImageElement): void {
    this.image = image;
    this.preview = image;
    this.applied = false;
    this.interactions.clearSelection();
    this.viewport.reset();
    this.resize({ width: image.naturalWidth, height: image.naturalHeight });
  }

  /** Returns to the original photo while keeping the corner selection editable. */
  showSourceImage(): void {
    if (!this.image) return;
    this.preview = this.image;
    this.applied = false;
    this.interactions.clearSelection();
    this.viewport.reset();
    this.resize({ width: this.image.naturalWidth, height: this.image.naturalHeight });
  }

  setAppliedPreview(canvas: HTMLCanvasElement, imageQuad: Quad): void {
    this.preview = canvas;
    this.applied = true;
    this.interactions.clearSelection();
    // Normalize to 0-1 for internal representation.
    const normalize = (quad: Quad): Quad => quad.map((point) => ({
      x: point.x / canvas.width,
      y: point.y / canvas.height,
    })) as unknown as Quad;
    // The crop starts inside the transformed photo (imageQuad min/max)
    const normalizedImageQuad = normalize(imageQuad);
    this.crop = {
      top: Math.max(normalizedImageQuad[0].y, normalizedImageQuad[1].y),
      right: Math.min(normalizedImageQuad[1].x, normalizedImageQuad[2].x),
      bottom: Math.min(normalizedImageQuad[2].y, normalizedImageQuad[3].y),
      left: Math.max(normalizedImageQuad[0].x, normalizedImageQuad[3].x),
    };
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
        ? boundsCorners(this.crop).map((p) => this.viewport.toScreen(p))
        : null,
      setQuad: (quad) => { this.normalized = quad; this.draw(); this.onChange(); },
      setCrop: (crop) => { this.crop = crop; this.draw(); },
      viewport: () => this.viewport,
      hasPreview: () => this.preview !== null,
      viewChanged: () => { this.draw(); this.emitZoom(); },
      notifyChange: () => this.onChange(),
      announce: (message) => this.onAnnounce?.(message),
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
    return { ...this.crop };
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
    this.interactions.clearSelection();
    this.draw();
  }

  setCrop(crop: Bounds): void {
    this.crop = crop;
    this.draw();
  }
}
