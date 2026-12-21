import type { CropRect } from "../crop-rect";
import type { Point, Quad } from "../types";
import type { EditorStage } from "../editor";
import type { Viewport } from "./viewport";
import { hatchUnderEdge } from "../geometry";

const BOTTOM_HATCH_DEPTH = 12;
const BOTTOM_HATCH_SPACING = 8;

export interface EditorScene {
  readonly preview: CanvasImageSource;
  readonly viewportState: Viewport;
  readonly quad: Quad;
  readonly crop: CropRect;
  readonly applied: boolean;
  readonly activeHandle: number;
  readonly activeCropHandle: number;
  readonly stage: EditorStage;
}

/** Draws the preview and overlays. All geometry is in CSS pixels (the context is DPR-scaled by the editor). */
export function drawEditor(context: CanvasRenderingContext2D, scene: EditorScene): void {
  context.clearRect(0, 0, scene.viewportState.canvasSize().width, scene.viewportState.canvasSize().height);
  const view = scene.viewportState.view();
  const previewSize = scene.viewportState.previewSize();
  context.drawImage(
    scene.preview,
    view.x,
    view.y,
    previewSize.width * view.scale,
    previewSize.height * view.scale,
  );

  if (scene.stage === "corners") {
    const display = scene.quad.map((point) => scene.viewportState.toScreen(point));
    const center = {
      x: (display[0]!.x + display[1]!.x + display[2]!.x + display[3]!.x) / 4,
      y: (display[0]!.y + display[1]!.y + display[2]!.y + display[3]!.y) / 4,
    };
    drawQuadOutline(context, display);
    drawBottomIndicator(context, display[2]!, display[3]!, center);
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
    const cropDisplay = scene.crop.corners().map((point) => scene.viewportState.toScreen(point));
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

function drawBottomIndicator(
  context: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  center: Point,
): void {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length <= 16) return;

  const ux = dx / length;
  const uy = dy / length;
  // Normal pointing away from the quad interior so the hatch sits under the edge.
  let nx = -uy;
  let ny = ux;
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  if (nx * (midX - center.x) + ny * (midY - center.y) < 0) {
    nx = -nx;
    ny = -ny;
  }

  const segments = hatchUnderEdge(
    start,
    end,
    { x: nx, y: ny },
    BOTTOM_HATCH_DEPTH,
    BOTTOM_HATCH_SPACING,
  );
  if (segments.length === 0) return;

  context.beginPath();
  for (const segment of segments) {
    context.moveTo(segment.start.x, segment.start.y);
    context.lineTo(segment.end.x, segment.end.y);
  }
  context.strokeStyle = "rgba(255, 213, 106, 0.45)";
  context.lineWidth = 1;
  context.stroke();
}
