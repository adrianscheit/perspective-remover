# Perspective Remover

A local, full-screen browser editor that rectifies a quadrilateral in an image and exports the cropped result as PNG or JPG.

## Features

- Load a browser-supported raster image (PNG, JPG, WebP, GIF, AVIF, BMP) via the file picker, drag and drop, or clipboard paste
- Drag four orange corner handles or move the flat-surface quadrilateral by dragging a border
- Edit corners with the keyboard: press `1`–`4` to select a corner, arrow keys to nudge it, `Shift` for larger steps, `Esc` to deselect
- Estimate the rectangle's aspect ratio from its four corners or enter a custom width-to-height ratio
- Apply the perspective transform in-browser
- Return to the corner stage with **Edit corners** without reloading the image
- Add a separate crop frame around the transformed image
- Export PNG (with transparency) or JPG (on a white background)
- Pan and zoom the workspace for precise placement

Processing happens entirely in the browser. Source images are never uploaded.

The output resolution follows the pixel size of the selected area without upscaling, capped at a 4096 px long side. The transformed canvas is scaled down automatically if it would exceed browser canvas limits.

## Requirements

- [Bun](https://bun.sh/) 1.2 or newer

## Run locally

```bash
bun install
bun run dev
```

Open `http://localhost:4173`.

The development and preview servers bind to `localhost` and serve only the app's known files, with the same CSP and security headers used by the app.

## Workflow

1. Choose a photo (file picker, drag and drop, or paste from the clipboard).
2. Drag the orange handles to align the four corners with the flat surface shown in the photo.
3. Choose an aspect-ratio strategy, then apply the transform. The automatic estimate assumes square pixels, a centered principal point, and negligible lens distortion; the user-provided strategy accepts a width-to-height ratio.
4. Resize or move the dashed crop frame. The crop is initialized around the largest opaque rectangular region.
5. Choose PNG or JPG and export.

Use **Edit corners** in the crop stage to adjust the corner positions or aspect ratio and apply again; the original photo stays loaded.

PNG exports preserve transparency outside the selected image. JPG exports use a white background. Download names include the original filename stem, `-perspective-removed`, and a timestamp.

If the selected geometry cannot produce a valid ratio under the centered-camera model, adjust the corners or use a less oblique view.

## Controls

- Scroll or pinch to zoom toward the pointer
- Drag empty space, hold Space and drag, or middle-drag to pan; this works at 100% zoom too
- Double-click to toggle between fit and 2.5× zoom
- Use `+`, `-`, or `0` to zoom in, zoom out, or reset
- Use the toolbar at the bottom-right for zoom controls; the percentage button resets the view to fit
- With the canvas focused, press `1`–`4` to select a corner (or crop corner), arrow keys to move it, `Shift`+arrow for 10 px steps, `Esc` to deselect
- Drag and drop an image anywhere on the page, or paste an image from the clipboard

The maximum relative zoom is 16×.

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the live development server |
| `bun run test` | Run the unit test suite |
| `bun run test:e2e` | Run Playwright end-to-end tests (install browsers with `bunx playwright install` first) |
| `bun run test:e2e:ui` | Run Playwright end-to-end tests in UI mode |
| `bun run test:watch` | Run tests in watch mode |
| `bun run check` | Run strict TypeScript checking |
| `bun run build` | Create a static build in `dist/` |
| `bun run preview` | Serve the existing `dist/` build |

The `dist/` output can be hosted by any static web server.

## Project structure

- `src/app.ts` — application orchestration and export workflow
- `src/editor.ts` — editor state and canvas integration
- `src/editor/interactions.ts` — pointer, keyboard, wheel, pinch, and pan handling
- `src/editor/viewport.ts` — fit, resize, zoom, pan, and coordinate transforms
- `src/editor/hit-test.ts` — handle and edge hit testing
- `src/editor/render.ts` — canvas rendering
- `src/aspect-ratio.ts` — registered automatic and user-provided ratio strategies
- `src/output-size.ts` — adaptive output size with a long-side cap
- `src/geometry.ts` — quadrilateral operations and hatch geometry
- `src/homography.ts` — projective transform between four point pairs
- `src/crop-rect.ts` — normalized crop frame with corner and edge editing
- `src/warp.ts` — perspective sampling and canvas encoding
- `src/warp-layout.ts` — pure warp layout: output canvas size, transformed photo outline
- `src/types.ts` — shared geometry types
- `scripts/security-headers.ts` — CSP, permissions policy, and hardening headers
- `tests/` — independent unit tests
- `e2e/` — Playwright workflows for transforming, cropping, and exporting images
