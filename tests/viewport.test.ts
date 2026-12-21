import { describe, expect, test } from "bun:test";
import { hitTest } from "../src/editor/hit-test";
import { clampNormalized, MAX_RELATIVE_ZOOM, Viewport } from "../src/editor/viewport";
import type { RectSize } from "../src/types";

const preview: RectSize = { width: 1000, height: 500 };
const canvasSize: RectSize = { width: 500, height: 500 };
const createViewport = (): Viewport => new Viewport(preview, canvasSize);

describe("Viewport", () => {
  test("fits the preview in the canvas and handles degenerate sizes", () => {
    const view = createViewport();
    expect(view.fit()).toEqual({ scale: 0.5, x: 0, y: 125 });
    expect(view.relativeZoom()).toBe(1);
    expect(view.isZoomed()).toBe(false);
    expect(new Viewport({ width: 0, height: 10 }, canvasSize).fit()).toEqual({ scale: 1, x: 0, y: 0 });
  });

  test("keeps the anchored preview point stationary", () => {
    const view = createViewport();
    const anchor = { x: 250, y: 200 };
    const before = view.toNormalized(anchor);
    view.zoomAtPoint(anchor, 2);
    expect(view.relativeZoom()).toBeCloseTo(2, 10);
    const after = view.toNormalized(anchor);
    expect(after.x).toBeCloseTo(before.x, 10);
    expect(after.y).toBeCloseTo(before.y, 10);
  });
  test("zooming out past fit snaps back to fit", () => {
    const view = createViewport();
    view.zoomAtPoint({ x: 250, y: 250 }, 2);
    expect(view.zoomAtPoint({ x: 10, y: 10 }, 0.01)).toEqual(view.fit());
  });
  test("clamps at MAX_RELATIVE_ZOOM", () => {
    const view = createViewport();
    view.zoomAtPoint({ x: 250, y: 250 }, 1000);
    expect(view.relativeZoom()).toBeCloseTo(MAX_RELATIVE_ZOOM, 10);
  });
  test("keeps the anchor stationary when a zoom request crosses the maximum", () => {
    const view = createViewport();
    const anchor = { x: 200, y: 200 };
    view.zoomAtPoint({ x: 250, y: 250 }, 8);
    const before = view.toNormalized(anchor);
    view.zoomAtPoint(anchor, 1000);

    expect(view.relativeZoom()).toBeCloseTo(MAX_RELATIVE_ZOOM, 10);
    const after = view.toNormalized(anchor);
    expect(after.x).toBeCloseTo(before.x, 10);
    expect(after.y).toBeCloseTo(before.y, 10);
  });
  test("ignores invalid factors", () => {
    const view = createViewport();
    expect(view.zoomAtPoint({ x: 0, y: 0 }, 0)).toEqual(view.fit());
    expect(view.zoomAtPoint({ x: 0, y: 0 }, Number.NaN)).toEqual(view.fit());
  });

  test("zoomToRelative(1) returns to fit", () => {
    const view = createViewport();
    view.zoomToRelative(4, { x: 250, y: 250 });
    expect(view.zoomToRelative(1, { x: 250, y: 250 })).toEqual(view.fit());
  });
  test("fit zoom pans and zoomed views remain bounded", () => {
    const view = createViewport();
    const fitPanned = view.panBy(100, 100);
    expect(view.relativeZoom(fitPanned)).toBe(1);
    expect(view.isMoved(fitPanned)).toBe(true);
    expect(fitPanned).not.toEqual(view.fit());
    view.reset();
    expect(view.view()).toEqual(view.fit());
    view.zoomAtPoint({ x: 250, y: 250 }, 2);
    const panned = view.panBy(-100000, -100000);
    // at 2x the image is 1000x500 on screen; origin is clamped so >=80px stays visible
    expect(panned.x).toBeGreaterThanOrEqual(80 - preview.width * panned.scale);
    expect(panned.x).toBeLessThanOrEqual(canvasSize.width - 80);
    expect(view.setView(panned)).toEqual(panned);
  });

  test("normalized <-> screen is inverse at any zoom", () => {
    const view = createViewport();
    view.zoomAtPoint({ x: 123, y: 321 }, 3);
    const n = { x: 0.37, y: 0.62 };
    const round = view.toNormalized(view.toScreen(n));
    expect(round.x).toBeCloseTo(n.x, 10);
    expect(round.y).toBeCloseTo(n.y, 10);
    expect(clampNormalized({ x: -1, y: 2 })).toEqual({ x: 0, y: 1 });
  });

  test("preserves relative zoom and center point across resize", () => {
    const view = createViewport();
    view.zoomAtPoint({ x: 250, y: 250 }, 2);
    const centerBefore = view.toNormalized({ x: 250, y: 250 });
    const newCanvasSize: RectSize = { width: 1000, height: 250 };
    view.resize(preview, newCanvasSize);
    expect(view.relativeZoom()).toBeCloseTo(2, 10);
    const centerAfter = view.toNormalized({ x: 500, y: 125 });
    expect(centerAfter.x).toBeCloseTo(centerBefore.x, 8);
    expect(centerAfter.y).toBeCloseTo(centerBefore.y, 8);
  });
  test("unzoomed views refit to the new fit", () => {
    const view = createViewport();
    view.resize(preview, { width: 800, height: 800 });
    expect(view.view()).toEqual({ scale: 0.8, x: 0, y: 200 });
  });
});

describe("hitTest", () => {
  const quad = [{ x: 100, y: 100 }, { x: 400, y: 100 }, { x: 400, y: 400 }, { x: 100, y: 400 }];
  test("priority: quad handle > crop handle > crop edge > quad edge > none", () => {
    expect(hitTest({ x: 102, y: 98 }, quad, null).kind).toBe("quad-handle");
    const crop = [{ x: 150, y: 150 }, { x: 350, y: 150 }, { x: 350, y: 350 }, { x: 150, y: 350 }];
    expect(hitTest({ x: 151, y: 151 }, quad, crop).kind).toBe("crop-handle");
    expect(hitTest({ x: 250, y: 151 }, quad, crop).kind).toBe("crop-edge");
    expect(hitTest({ x: 250, y: 101 }, quad, null).kind).toBe("quad-edge");
    expect(hitTest({ x: 999, y: 999 }, quad, crop).kind).toBe("none");
  });
});
