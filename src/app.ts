import {
  DEFAULT_ASPECT_RATIO_STRATEGY,
  estimateAspectRatio,
  isAspectRatioStrategy,
  USER_PROVIDED_RATIO_STRATEGY,
  type AspectRatioStrategy,
} from "./aspect-ratio";
import { largestOpaqueRect } from "./crop";
import { QuadEditor } from "./editor";
import { isConvexQuad, outputSize, quadArea } from "./geometry";
import type { Quad } from "./types";
import { canvasToBlob, warpImage } from "./warp";

const INITIAL_QUAD: Quad = [
  { x: 0.18, y: 0.20 },
  { x: 0.82, y: 0.20 },
  { x: 0.82, y: 0.80 },
  { x: 0.18, y: 0.80 },
];

export class App {
  private readonly editor: QuadEditor;
  private readonly resultCanvas: HTMLCanvasElement;
  private readonly status: HTMLElement;
  private readonly ratioStrategySelect: HTMLSelectElement;
  private readonly userRatioInput: HTMLInputElement;
  private readonly userRatioControls: HTMLElement;
  private readonly fileInput: HTMLInputElement;
  private readonly formatSelect: HTMLSelectElement;
  private originalFileName = "image";
  private readonly zoomLevelButton: HTMLButtonElement;
  private readonly zoomInButton: HTMLButtonElement;
  private readonly zoomOutButton: HTMLButtonElement;
  private readonly zoomFitButton: HTMLButtonElement;
  private readonly stageTitle: HTMLElement;
  private readonly stageFile: HTMLElement;
  private readonly stagePoints: HTMLElement;
  private readonly stageCrop: HTMLElement;
  private readonly newFileButton: HTMLElement;
  private readonly newFileInput: HTMLInputElement;
  private transformApplied = false;

  constructor(
    root: HTMLElement,
    private readonly aspectRatioStrategy: AspectRatioStrategy = DEFAULT_ASPECT_RATIO_STRATEGY,
  ) {
    const canvas = this.required<HTMLCanvasElement>(root, "sourceCanvas");
    this.resultCanvas = document.createElement("canvas");
    this.status = this.required<HTMLElement>(root, "status");
    this.ratioStrategySelect = this.required<HTMLSelectElement>(root, "ratioStrategySelect");
    this.userRatioInput = this.required<HTMLInputElement>(root, "userRatioInput");
    this.userRatioControls = this.required<HTMLElement>(root, "userRatioControls");
    this.fileInput = this.required<HTMLInputElement>(root, "fileInput");
    this.formatSelect = this.required<HTMLSelectElement>(root, "formatSelect");
    this.stageTitle = this.required<HTMLElement>(root, "stageTitle");
    this.stageFile = this.required<HTMLElement>(root, "stageFile");
    this.stagePoints = this.required<HTMLElement>(root, "stagePoints");
    this.stageCrop = this.required<HTMLElement>(root, "stageCrop");
    this.newFileButton = this.required<HTMLElement>(root, "newFileButton");
    this.newFileInput = this.required<HTMLInputElement>(root, "newFileInput");
    this.zoomLevelButton = this.required<HTMLButtonElement>(root, "zoomLevelButton");
    this.zoomInButton = this.required<HTMLButtonElement>(root, "zoomInButton");
    this.zoomOutButton = this.required<HTMLButtonElement>(root, "zoomOutButton");
    this.zoomFitButton = this.required<HTMLButtonElement>(root, "zoomFitButton");
    this.editor = new QuadEditor(
      canvas,
      INITIAL_QUAD,
      () => this.validateSelection(false),
      (zoom) => this.updateZoomToolbar(zoom.relative, zoom.zoomed),
    );

    this.zoomInButton.addEventListener("click", () => this.editor.zoomIn());
    this.zoomOutButton.addEventListener("click", () => this.editor.zoomOut());
    this.zoomLevelButton.addEventListener("click", () => this.editor.resetView());
    this.zoomFitButton.addEventListener("click", () => this.editor.resetView());
    this.updateZoomToolbar(1, false);

    this.ratioStrategySelect.value = this.aspectRatioStrategy;
    this.ratioStrategySelect.addEventListener("change", () => this.updateRatioControls());
    this.updateRatioControls();
    this.fileInput.addEventListener("change", () => void this.loadFile(this.fileInput));
    this.newFileInput.addEventListener("change", () => void this.loadFile(this.newFileInput));
    this.required<HTMLButtonElement>(root, "applyButton").addEventListener("click", () => this.apply());
    this.required<HTMLButtonElement>(root, "exportButton").addEventListener("click", () => void this.export());
    this.setStage("file");
  }

  private updateZoomToolbar(relative: number, zoomed: boolean): void {
    this.zoomLevelButton.textContent = `${Math.round(relative * 100)}%`;
    this.zoomFitButton.disabled = !zoomed;
    this.zoomLevelButton.disabled = !zoomed;
  }

  private updateRatioControls(): void {
    this.userRatioControls.hidden = this.ratioStrategySelect.value !== USER_PROVIDED_RATIO_STRATEGY;
  }

  private required<T extends HTMLElement>(root: HTMLElement, id: string): T {
    const element = root.querySelector<T>(`#${id}`);
    if (!element) throw new Error(`Missing #${id}`);
    return element;
  }

  private async loadFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = "async";

    try {
      await new Promise<void>((resolve, reject) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => reject(new Error("Image loading failed")), { once: true });
        image.src = objectUrl;
      });
      if (image.naturalWidth === 0 || image.naturalHeight === 0) {
        throw new Error("Image has no dimensions");
      }
      this.originalFileName = file.name.replace(/\.[^.]+$/, "");
      this.editor.setImage(image);
      this.editor.setQuad(INITIAL_QUAD);
      this.resultCanvas.dataset.ready = "false";
      this.transformApplied = false;
      this.setStage("points");
      this.status.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight}px`;
    } catch(e) {
      console.error(e);
      this.status.textContent = "Could not load that image. Choose a browser-supported image file.";
    } finally {
      URL.revokeObjectURL(objectUrl);
      input.value = "";
    }
  }

  private validateSelection(showReady: boolean): boolean {
    const image = this.editor.getPreviewSource();
    if (!image) {
      this.status.textContent = "Choose an image first.";
      return false;
    }
    const quad = this.editor.toNaturalQuad();
    if (!isConvexQuad(quad) || quadArea(quad) < 1000) {
      this.status.textContent = "The four corners must form a clear convex area.";
      return false;
    }
    if (showReady) this.status.textContent = "Selection ready. Apply when satisfied.";
    return true;
  }

  private apply(): void {
    if (this.transformApplied) {
      this.setStage("crop");
      return;
    }
    if (!this.validateSelection(false)) return;
    const image = this.editor.getImage();
    if (!image) return;

    try {
      const sourceQuad = this.editor.toNaturalQuad();
      const strategy = this.ratioStrategySelect.value;
      if (!isAspectRatioStrategy(strategy)) throw new Error("Choose an aspect-ratio strategy.");
      const ratio = estimateAspectRatio(
        sourceQuad,
        image.naturalWidth,
        image.naturalHeight,
        strategy,
        strategy === USER_PROVIDED_RATIO_STRATEGY ? Number(this.userRatioInput.value) : undefined,
      );
      const size = outputSize(ratio, 1);
      const result = warpImage(image, sourceQuad, size);
      this.resultCanvas.width = result.canvas.width;
      this.resultCanvas.height = result.canvas.height;
      const context = this.resultCanvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D context unavailable");
      context.clearRect(0, 0, this.resultCanvas.width, this.resultCanvas.height);
      context.drawImage(result.canvas, 0, 0);
      this.resultCanvas.dataset.ready = "true";
      this.transformApplied = true;
      this.editor.setAppliedPreview(this.resultCanvas, result.selectedQuad);
      this.setLargestAlphaCrop();
      this.setStage("crop");
      this.status.textContent = `Transform applied · ${result.canvas.width} × ${result.canvas.height}px`;
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : "Could not apply the transform.";
    }
  }

  private createCropExport(): HTMLCanvasElement {
    const bounds = this.editor.getCropBounds();
    const left = Math.round(bounds.left * this.resultCanvas.width);
    const top = Math.round(bounds.top * this.resultCanvas.height);
    const right = Math.round(bounds.right * this.resultCanvas.width);
    const bottom = Math.round(bounds.bottom * this.resultCanvas.height);
    const width = Math.max(1, right - left);
    const height = Math.max(1, bottom - top);
    const output = document.createElement("canvas");
    output.width = width;
    output.height = height;
    const context = output.getContext("2d");
    if (!context) throw new Error("Canvas 2D context unavailable");

    const sourceLeft = Math.max(0, left);
    const sourceTop = Math.max(0, top);
    const sourceRight = Math.min(this.resultCanvas.width, right);
    const sourceBottom = Math.min(this.resultCanvas.height, bottom);
    const sourceWidth = Math.max(0, sourceRight - sourceLeft);
    const sourceHeight = Math.max(0, sourceBottom - sourceTop);
    if (sourceWidth > 0 && sourceHeight > 0) {
      context.drawImage(
        this.resultCanvas,
        sourceLeft,
        sourceTop,
        sourceWidth,
        sourceHeight,
        sourceLeft - left,
        sourceTop - top,
        sourceWidth,
        sourceHeight,
      );
    }
    return output;
  }

  private async export(): Promise<void> {
    if (this.resultCanvas.dataset.ready !== "true") {
      this.status.textContent = "Apply the transform before exporting.";
      return;
    }
    try {
      const format = this.formatSelect.value === "jpeg" ? "jpeg" : "png";
      const cropped = this.createCropExport();
      const blob = await canvasToBlob(cropped, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const stem = this.originalFileName.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "-") || "image";
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").replace("Z", "");
      link.href = url;
      link.download = `${stem}-perspective-removed-${timestamp}.${format === "jpeg" ? "jpg" : "png"}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      this.status.textContent = `${format === "jpeg" ? "JPG" : "PNG"} exported.`;
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : "Could not export image.";
    }
  }

  private setStage(stage: "file" | "points" | "crop"): void {
    this.stageFile.hidden = stage !== "file";
    this.stagePoints.hidden = stage !== "points";
    this.stageCrop.hidden = stage !== "crop";
    this.newFileButton.hidden = stage === "file";
    this.stageTitle.textContent = stage === "file"
      ? "1. Choose a file"
      : stage === "points"
        ? "2. Four corners"
        : "3. Crop and export";
    this.editor.setStage(stage === "crop" ? "crop" : "points");
  }

  private setLargestAlphaCrop(): void {
    const width = this.resultCanvas.width;
    const height = this.resultCanvas.height;
    if (width < 1 || height < 1) return;

    const context = this.resultCanvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;

    const pixels = context.getImageData(0, 0, width, height).data;
    const normalizedBounds = this.editor.getTransformedImageBounds();
    const bounds = {
      left: normalizedBounds.left * width,
      top: normalizedBounds.top * height,
      right: normalizedBounds.right * width,
      bottom: normalizedBounds.bottom * height,
    };
    const best = largestOpaqueRect(pixels, width, height, bounds);

    this.editor.setCrop([
      { x: best.left / width, y: best.top / height },
      { x: best.right / width, y: best.top / height },
      { x: best.right / width, y: best.bottom / height },
      { x: best.left / width, y: best.bottom / height },
    ]);
  }
}
