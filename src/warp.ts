import type { Quad, RectSize } from "./types";
import { WarpLayout } from "./warp-layout";

export interface WarpResult {
  readonly canvas: HTMLCanvasElement;
  readonly photoOutline: Quad;
}

export function warpImage(source: HTMLImageElement | HTMLCanvasElement, sourceQuad: Quad, destinationSize: RectSize): WarpResult {
  const sourceWidth = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const sourceHeight = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;

  const { warpLayout } = WarpLayout.fit(sourceQuad, { width: sourceWidth, height: sourceHeight }, destinationSize);
  const destinationWidth = warpLayout.canvasSize.width;
  const destinationHeight = warpLayout.canvasSize.height;

  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = sourceWidth;
  sourceCanvas.height = sourceHeight;
  const sourceContext = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!sourceContext) throw new Error("Canvas 2D context unavailable");
  sourceContext.drawImage(source, 0, 0);
  const sourcePixels = sourceContext.getImageData(0, 0, sourceWidth, sourceHeight);

  const destination = document.createElement("canvas");
  destination.width = destinationWidth;
  destination.height = destinationHeight;
  const destinationContext = destination.getContext("2d");
  if (!destinationContext) throw new Error("Canvas 2D context unavailable");
  const destinationPixels = destinationContext.createImageData(destinationWidth, destinationHeight);

  const h = warpLayout.destinationToSource;
  const h00 = h[0][0]!;
  const h01 = h[0][1]!;
  const h02 = h[0][2]!;
  const h10 = h[1][0]!;
  const h11 = h[1][1]!;
  const h12 = h[1][2]!;
  const h20 = h[2][0]!;
  const h21 = h[2][1]!;
  const h22 = h[2][2]!;

  const sourceData = sourcePixels.data;
  const destinationData = destinationPixels.data;
  const sourceStride = sourceWidth * 4;

  for (let y = 0; y < destinationHeight; y++) {
    const row0y = h01 * y + h02;
    const row1y = h11 * y + h12;
    const row2y = h21 * y + h22;
    const destinationRowOffset = y * destinationWidth * 4;

    for (let x = 0; x < destinationWidth; x++) {
      const denominator = h20 * x + row2y;
      if (Math.abs(denominator) < 1e-12) continue;

      const sx = (h00 * x + row0y) / denominator;
      const sy = (h10 * x + row1y) / denominator;
      if (sx < 0 || sy < 0 || sx >= sourceWidth - 1 || sy >= sourceHeight - 1) continue;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const tx = sx - x0;
      const ty = sy - y0;
      const invTx = 1 - tx;
      const invTy = 1 - ty;

      const topLeft = (y0 * sourceWidth + x0) * 4;
      const topRight = topLeft + 4;
      const bottomLeft = topLeft + sourceStride;
      const bottomRight = bottomLeft + 4;
      const destinationOffset = destinationRowOffset + x * 4;

      for (let channel = 0; channel < 4; channel++) {
        const top = sourceData[topLeft + channel]! * invTx + sourceData[topRight + channel]! * tx;
        const bottom = sourceData[bottomLeft + channel]! * invTx + sourceData[bottomRight + channel]! * tx;
        destinationData[destinationOffset + channel] = top * invTy + bottom * ty;
      }
    }
  }

  destinationContext.putImageData(destinationPixels, 0, 0);

  return { canvas: destination, photoOutline: warpLayout.photoOutline };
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
