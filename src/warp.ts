import { transformPoint } from "./geometry";
import type { Quad, RectSize } from "./types";
import { computeWarpLayout } from "./warp-layout";

export interface WarpResult {
  readonly canvas: HTMLCanvasElement;
  readonly imageQuad: Quad;
}

export function warpImage(source: HTMLImageElement | HTMLCanvasElement, sourceQuad: Quad, size: RectSize): WarpResult {
  const sourceWidth = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const sourceHeight = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;

  const layout = computeWarpLayout(sourceQuad, { width: sourceWidth, height: sourceHeight }, size);
  const destinationWidth = layout.canvasSize.width;
  const destinationHeight = layout.canvasSize.height;
  if (destinationWidth > 16000 || destinationHeight > 16000) {
    throw new Error("The selected area is too close to degenerate. Adjust the corners.");
  }

  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = sourceWidth;
  sourceCanvas.height = sourceHeight;
  const sourceContext = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!sourceContext) throw new Error("Canvas 2D context unavailable");
  sourceContext.drawImage(source, 0, 0);
  const sourcePixels = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);

  const destinationToSource = layout.destinationToSource;
  const destination = document.createElement("canvas");
  destination.width = destinationWidth;
  destination.height = destinationHeight;
  const destinationContext = destination.getContext("2d");
  if (!destinationContext) throw new Error("Canvas 2D context unavailable");
  const destinationPixels = destinationContext.createImageData(destinationWidth, destinationHeight);

  for (let y = 0; y < destinationHeight; y++) {
    for (let x = 0; x < destinationWidth; x++) {
      const point = transformPoint(destinationToSource, { x, y });
      const sx = point.x;
      const sy = point.y;
      const destinationOffset = (y * destinationWidth + x) * 4;

      if (sx < 0 || sy < 0 || sx >= sourceWidth - 1 || sy >= sourceHeight - 1) continue;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = x0 + 1;
      const y1 = y0 + 1;
      const tx = sx - x0;
      const ty = sy - y0;

      for (let channel = 0; channel < 4; channel++) {
        const top = sourcePixels.data[(y0 * sourceWidth + x0) * 4 + channel]! * (1 - tx)
          + sourcePixels.data[(y0 * sourceWidth + x1) * 4 + channel]! * tx;
        const bottom = sourcePixels.data[(y1 * sourceWidth + x0) * 4 + channel]! * (1 - tx)
          + sourcePixels.data[(y1 * sourceWidth + x1) * 4 + channel]! * tx;
        destinationPixels.data[destinationOffset + channel] = top * (1 - ty) + bottom * ty;
      }
    }
  }

  destinationContext.putImageData(destinationPixels, 0, 0);

  return { canvas: destination, imageQuad: layout.imageQuad };
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: "png" | "jpeg" = "png"): Promise<Blob> {
  if (format === "jpeg") {
    const jpegCanvas = document.createElement("canvas");
    jpegCanvas.width = canvas.width;
    jpegCanvas.height = canvas.height;
    const context = jpegCanvas.getContext("2d");
    if (!context) return Promise.reject(new Error("Canvas 2D context unavailable"));
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, jpegCanvas.width, jpegCanvas.height);
    context.drawImage(canvas, 0, 0);
    return encodeCanvas(jpegCanvas, "image/jpeg", "Could not encode JPG");
  }
  return encodeCanvas(canvas, "image/png", "Could not encode PNG");
}

function encodeCanvas(canvas: HTMLCanvasElement, mimeType: string, errorMessage: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(errorMessage)), mimeType, 0.92);
  });
}
