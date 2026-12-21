import { describe, expect, test } from "bun:test";
import { CropRect } from "../src/crop-rect";
import type { Quad } from "../src/types";

describe("CropRect", () => {
  test("starts full and exposes corners in quad order", () => {
    expect(CropRect.FULL.corners()).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]);
    expect(CropRect.FULL.corner(2)).toEqual({ x: 1, y: 1 });
    expect(CropRect.FULL.corner(4)).toBeUndefined();
  });

  test("resizes from a corner and clamps to the unit square", () => {
    const crop = new CropRect(0.2, 0.3, 0.8, 0.9);
    expect(crop.resizedToCorner(0, { x: 0.1, y: 0.05 })).toEqual(new CropRect(0.1, 0.05, 0.8, 0.9));
    expect(crop.resizedToCorner(1, { x: 1.4, y: 0.25 })).toEqual(new CropRect(0.2, 0.25, 1, 0.9));
    expect(crop.resizedToCorner(2, { x: 0.5, y: 1.3 })).toEqual(new CropRect(0.2, 0.3, 0.5, 1));
    expect(crop.resizedToCorner(3, { x: 0.05, y: 0.4 })).toEqual(new CropRect(0.05, 0.3, 0.8, 0.4));
  });

  test("keeps the rectangle valid when a dragged corner crosses the opposite side", () => {
    const crop = new CropRect(0.2, 0.2, 0.8, 0.8);
    expect(crop.resizedToCorner(0, { x: 0.95, y: 0.9 })).toEqual(new CropRect(0.8, 0.8, 0.8, 0.8));
    expect(crop.resizedToCorner(2, { x: 0.05, y: 0.1 })).toEqual(new CropRect(0.2, 0.2, 0.2, 0.2));
  });

  test("moves one edge by an offset within the unit square", () => {
    const crop = new CropRect(0.25, 0.25, 0.75, 0.75);
    expect(crop.movedEdge(0, -0.125)).toEqual(new CropRect(0.25, 0.125, 0.75, 0.75));
    expect(crop.movedEdge(1, 0.25)).toEqual(new CropRect(0.25, 0.25, 1, 0.75));
    expect(crop.movedEdge(2, 0.25)).toEqual(new CropRect(0.25, 0.25, 0.75, 1));
    expect(crop.movedEdge(3, -0.125)).toEqual(new CropRect(0.125, 0.25, 0.75, 0.75));
  });

  test("clamps edge movement against the opposite edge", () => {
    const crop = new CropRect(0.2, 0.3, 0.8, 0.9);
    expect(crop.movedEdge(0, 1)).toEqual(new CropRect(0.2, 0.9, 0.8, 0.9));
    expect(crop.movedEdge(1, -1)).toEqual(new CropRect(0.2, 0.3, 0.2, 0.9));
    expect(crop.movedEdge(2, -1)).toEqual(new CropRect(0.2, 0.3, 0.8, 0.3));
    expect(crop.movedEdge(3, 1)).toEqual(new CropRect(0.8, 0.3, 0.8, 0.9));
  });

  test("initializes from a transformed photo outline", () => {
    const outline: Quad = [
      { x: 20, y: 10 },
      { x: 180, y: 10 },
      { x: 180, y: 90 },
      { x: 20, y: 90 },
    ];
    const crop = CropRect.fromPhotoOutline(outline, { width: 200, height: 100 });
    expect(crop).toEqual(new CropRect(0.1, 0.1, 0.9, 0.9));
  });

  test("fits the crop inside a skewed photo outline", () => {
    const outline: Quad = [
      { x: 20, y: 10 },
      { x: 180, y: 20 },
      { x: 160, y: 90 },
      { x: 40, y: 80 },
    ];
    const crop = CropRect.fromPhotoOutline(outline, { width: 200, height: 100 });
    expect(crop).toEqual(new CropRect(0.2, 0.2, 0.8, 0.8));
  });

  test("converts normalized bounds to rounded pixel bounds", () => {
    const crop = new CropRect(0.1, 0.2, 0.9, 0.8);
    expect(crop.toPixelBounds({ width: 1000, height: 500 })).toEqual({
      left: 100,
      top: 100,
      right: 900,
      bottom: 400,
    });
  });
});
