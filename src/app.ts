import {
  DEFAULT_ASPECT_RATIO_STRATEGY,
  estimateAspectRatio,
  isAspectRatioStrategy,
  USER_PROVIDED_RATIO_STRATEGY,
  type AspectRatioStrategy,
} from "./aspect-ratio";
import { QuadEditor } from "./editor";
import { isConvexQuad, quadArea } from "./geometry";
import { selectionOutputSize } from "./output-size";
import type { Quad } from "./types";
import { canvasToBlob, warpImage } from "./warp";

const INITIAL_QUAD: Quad = [
  { x: 0.18, y: 0.20 },
  { x: 0.82, y: 0.20 },
  { x: 0.82, y: 0.80 },
  { x: 0.18, y: 0.80 },
];

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
]);
const MAX_SOURCE_PIXELS = 100_000_000;
const UNSUPPORTED_FILE_MESSAGE = "Choose a supported image file (PNG, JPG, WebP, GIF, AVIF, or BMP).";
const INVALID_SELECTION_MESSAGE = "The four corners must form a clear convex area.";
const READY_SELECTION_MESSAGE = "Selection ready. Apply when satisfied.";
const EXPORT_URL_REVOKE_DELAY_MS = 1000;

type AppStage = "file" | "points" | "crop";

const STAGE_TITLES: Record<AppStage, string> = {
  file: "📂 1. Choose a file",
  points: "🎯 2. Four corners",
  crop: "✂️ 3. Crop and export",
};

const DOCUMENT_TITLES: Record<AppStage, string> = {
  file: "Choose a file",
  points: "Four corners",
  crop: "Crop and export",
};

export class App {
  private readonly editor: QuadEditor;
  private readonly resultCanvas: HTMLCanvasElement;
  private readonly status: HTMLElement;
  private readonly ratioStrategySelect: HTMLSelectElement;
  private readonly userRatioInput: HTMLInputElement;
  private readonly userRatioControls: HTMLElement;
  private readonly fileInput: HTMLInputElement;
  private readonly formatSelect: HTMLSelectElement;
  private readonly zoomLevelButton: HTMLButtonElement;
  private readonly zoomInButton: HTMLButtonElement;
  private readonly zoomOutButton: HTMLButtonElement;
  private readonly stageTitle: HTMLElement;
  private readonly stageFile: HTMLElement;
  private readonly stagePoints: HTMLElement;
  private readonly stageCrop: HTMLElement;
  private readonly newFileButton: HTMLElement;
  private readonly newFileInput: HTMLInputElement;
  private readonly backButton: HTMLButtonElement;
  private readonly applyButton: HTMLButtonElement;
  private transformApplied = false;
  private applying = false;
  private originalFileName = "image";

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
    this.backButton = this.required<HTMLButtonElement>(root, "backButton");
    this.applyButton = this.required<HTMLButtonElement>(root, "applyButton");
    this.editor = new QuadEditor(
      canvas,
      INITIAL_QUAD,
      () => this.handleSelectionChange(),
      (zoom) => this.updateZoomToolbar(zoom.relative),
      (message) => { this.status.textContent = message; },
    );

    this.zoomInButton.addEventListener("click", () => this.editor.zoomIn());
    this.zoomOutButton.addEventListener("click", () => this.editor.zoomOut());
    this.zoomLevelButton.addEventListener("click", () => this.editor.resetView());
    this.updateZoomToolbar(1);

    this.ratioStrategySelect.value = this.aspectRatioStrategy;
    this.ratioStrategySelect.addEventListener("change", () => this.updateRatioControls());
    this.updateRatioControls();
    this.fileInput.addEventListener("change", () => this.handleFileInput(this.fileInput));
    this.newFileInput.addEventListener("change", () => this.handleFileInput(this.newFileInput));
    this.applyButton.addEventListener("click", () => void this.apply());
    this.required<HTMLButtonElement>(root, "exportButton").addEventListener("click", () => void this.export());
    this.backButton.addEventListener("click", () => this.backToCorners());
    this.wireFileDropAndPaste(root);
    this.setStage("file");
  }

  private updateZoomToolbar(relative: number): void {
    this.zoomLevelButton.textContent = `${Math.round(relative * 100)}%`;
  }

  private updateRatioControls(): void {
    this.userRatioControls.hidden = this.ratioStrategySelect.value !== USER_PROVIDED_RATIO_STRATEGY;
  }

  private required<T extends HTMLElement>(root: HTMLElement, id: string): T {
    const element = root.querySelector<T>(`#${id}`);
    if (!element) throw new Error(`Missing #${id}`);
    return element;
  }

  private wireFileDropAndPaste(root: HTMLElement): void {
    const hasFiles = (event: DragEvent): boolean =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");
    let dragDepth = 0;
    root.addEventListener("dragenter", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth += 1;
      root.classList.add("drag-over");
    });
    root.addEventListener("dragover", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });
    root.addEventListener("dragleave", (event) => {
      if (!hasFiles(event)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) root.classList.remove("drag-over");
    });
    root.addEventListener("drop", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = 0;
      root.classList.remove("drag-over");
      const file = event.dataTransfer?.files[0];
      if (file) void this.loadFile(file);
    });
    window.addEventListener("paste", (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement
        && (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
      ) {
        return;
      }
      const file = this.clipboardImage(event);
      if (!file) return;
      event.preventDefault();
      void this.loadFile(file);
    });
  }

  private clipboardImage(event: ClipboardEvent): File | null {
    for (const item of event.clipboardData?.items ?? []) {
      if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
      const file = item.getAsFile();
      if (file) return file;
    }
    return event.clipboardData?.files[0] ?? null;
  }

  private handleFileInput(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = "";
    if (file) void this.loadFile(file);
  }

  private async loadFile(file: File): Promise<void> {
    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      this.status.textContent = UNSUPPORTED_FILE_MESSAGE;
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = "async";
    let failureMessage = "Could not load that image. Choose a browser-supported image file.";

    try {
      await new Promise<void>((resolve, reject) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => reject(new Error("Image loading failed")), { once: true });
        image.src = objectUrl;
      });
      if (image.naturalWidth === 0 || image.naturalHeight === 0) {
        throw new Error("Image has no dimensions");
      }
      if (image.naturalWidth * image.naturalHeight > MAX_SOURCE_PIXELS) {
        failureMessage = "That image is too large to process. Choose an image under 100 megapixels.";
        throw new Error(failureMessage);
      }
      this.originalFileName = (file.name || "image").replace(/\.[^.]+$/, "");
      this.editor.setImage(image);
      this.editor.setQuad(INITIAL_QUAD);
      this.resultCanvas.dataset.ready = "false";
      this.transformApplied = false;
      this.setStage("points");
      this.status.textContent = `${file.name || "Pasted image"} · ${image.naturalWidth} × ${image.naturalHeight}px`;
    } catch (error) {
      console.error(error);
      this.status.textContent = failureMessage;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  private handleSelectionChange(): void {
    const valid = this.validateSelection(false);
    if (valid && this.status.textContent === INVALID_SELECTION_MESSAGE) {
      this.status.textContent = READY_SELECTION_MESSAGE;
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
      this.status.textContent = INVALID_SELECTION_MESSAGE;
      return false;
    }
    if (showReady) this.status.textContent = READY_SELECTION_MESSAGE;
    return true;
  }

  private async apply(): Promise<void> {
    if (this.applying) return;
    if (this.transformApplied) {
      this.setStage("crop");
      return;
    }
    if (!this.validateSelection(false)) return;
    const image = this.editor.getImage();
    if (!image) return;

    this.applying = true;
    this.applyButton.disabled = true;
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
      const size = selectionOutputSize(sourceQuad, ratio);
      this.status.textContent = "Transforming…";
      await nextFrame();
      await nextFrame();
      const result = warpImage(image, sourceQuad, size);
      this.resultCanvas.width = result.canvas.width;
      this.resultCanvas.height = result.canvas.height;
      const context = this.resultCanvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D context unavailable");
      context.clearRect(0, 0, this.resultCanvas.width, this.resultCanvas.height);
      context.drawImage(result.canvas, 0, 0);
      this.resultCanvas.dataset.ready = "true";
      this.transformApplied = true;
      this.editor.setAppliedPreview(this.resultCanvas, result.imageQuad);
      this.setStage("crop");
      this.status.textContent = `Transform applied · ${result.canvas.width} × ${result.canvas.height}px`;
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : "Could not apply the transform.";
    } finally {
      this.applying = false;
      this.applyButton.disabled = false;
    }
  }

  private backToCorners(): void {
    this.transformApplied = false;
    this.resultCanvas.dataset.ready = "false";
    this.editor.showSourceImage();
    this.setStage("points");
    this.status.textContent = "Adjust the corners or aspect ratio, then apply again.";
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
      setTimeout(() => URL.revokeObjectURL(url), EXPORT_URL_REVOKE_DELAY_MS);
      this.status.textContent = `${format === "jpeg" ? "JPG" : "PNG"} exported.`;
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : "Could not export image.";
    }
  }

  private setStage(stage: AppStage): void {
    this.stageFile.hidden = stage !== "file";
    this.stagePoints.hidden = stage !== "points";
    this.stageCrop.hidden = stage !== "crop";
    this.newFileButton.hidden = stage === "file";
    this.stageTitle.textContent = STAGE_TITLES[stage];
    document.title = `${DOCUMENT_TITLES[stage]} · Perspective Remover`;
    this.editor.setStage(stage === "crop" ? "crop" : "points");
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
