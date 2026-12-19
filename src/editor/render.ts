import type { Point, Quad, Bounds } from "../types";
import type { EditorStage } from "../editor";
import type { Viewport } from "./viewport";
import { boundsCorners } from "../geometry";

export interface EditorScene {
  readonly preview: CanvasImageSource;
  readonly viewportState: Viewport;
  readonly quad: Quad;
  readonly crop: Bounds;
  readonly applied: boolean;
  readonly activeHandle: number;
  readonly activeCropHandle: number;
  readonly stage: EditorStage;
}

/** Draws the preview and overlays. All geometry is in CSS pixels (the context is DPR-scaled by the editor). */
export function drawEditor(context: CanvasRenderingContext2D, scene: EditorScene): void {
  context.clearRect(0, 0, scene.viewportState.size.width, scene.viewportState.size.height);
  const { view, previewSize } = scene.viewportState;
  context.drawImage(
    scene.preview,
    view.x,
    view.y,
    previewSize.width * view.scale,
    previewSize.height * view.scale,
  );

  if (scene.stage === "points") {
    const display = scene.quad.map((point) => scene.viewportState.toScreen(point));
    drawQuadOutline(context, display);
    drawBottomArrow(context, display[2]!, display[3]!);
    display.forEach((point, index) => {
      context.beginPath();
      context.arc(point.x, point.y, 5.5, 0, Math.PI * 2);
      context.fillStyle = scene.activeHandle === index ? "rgba(255, 255, 255, 0.82)" : "rgba(255, 180, 40, 0.48)";
      context.fill();
      context.strokeStyle = "rgba(23, 26, 33, 0.72)";
      context.lineWidth = 1.25;
      context.stroke();
    });
  }

  if (scene.stage === "crop" && scene.applied) {
    const cropDisplay = boundsCorners(scene.crop).map((point) => scene.viewportState.toScreen(point));
    context.beginPath();
    context.moveTo(cropDisplay[0]!.x, cropDisplay[0]!.y);
    for (let i = 1; i < 4; i++) context.lineTo(cropDisplay[i]!.x, cropDisplay[i]!.y);
    context.closePath();
    context.setLineDash([8, 5]);
    context.strokeStyle = "rgba(180, 220, 255, 0.95)";
    context.lineWidth = 1.5;
    context.stroke();
    context.setLineDash([]);

    cropDisplay.forEach((point, index) => {
      context.beginPath();
      context.rect(point.x - 5, point.y - 5, 10, 10);
      context.fillStyle =
        scene.activeCropHandle === index ? "rgba(255,255,255,0.9)" : "rgba(180,220,255,0.58)";
      context.fill();
      context.strokeStyle = "rgba(23,26,33,0.8)";
      context.lineWidth = 1;
      context.stroke();
    });
  }
}

function drawQuadOutline(context: CanvasRenderingContext2D, display: readonly Point[]): void {
  context.beginPath();
  context.moveTo(display[0]!.x, display[0]!.y);
  for (let i = 1; i < display.length; i++) context.lineTo(display[i]!.x, display[i]!.y);
  context.closePath();
  context.fillStyle = "rgba(255, 180, 40, 0.07)";
  context.fill();
  context.strokeStyle = "rgba(255, 180, 40, 0.9)";
  context.lineWidth = 1.25;
  context.stroke();
}

function drawBottomArrow(context: CanvasRenderingContext2D, start: Point, end: Point): void {
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length <= 24) return;
  const ux = dx / length;
  const uy = dy / length;
  const arrowLength = Math.min(28, length * 0.18);
  const left = { x: mid.x - ux * arrowLength, y: mid.y - uy * arrowLength };
  const right = { x: mid.x + ux * arrowLength, y: mid.y + uy * arrowLength };

  context.beginPath();
  context.moveTo(left.x, left.y);
  context.lineTo(right.x, right.y);
  context.moveTo(left.x + ux * 7 - uy * 4, left.y + uy * 7 + ux * 4);
  context.lineTo(left.x, left.y);
  context.lineTo(left.x + ux * 7 + uy * 4, left.y + uy * 7 - ux * 4);
  context.moveTo(right.x - ux * 7 - uy * 4, right.y - uy * 7 + ux * 4);
  context.lineTo(right.x, right.y);
  context.moveTo(right.x - ux * 7 + uy * 4, right.y - uy * 7 - ux * 4);
  context.strokeStyle = "#ffd56a";
  context.lineWidth = 1.5;
  context.stroke();
}
