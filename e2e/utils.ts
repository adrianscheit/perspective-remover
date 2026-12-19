import type { Page } from "@playwright/test";

export async function createMockPhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 300;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context unavailable");
    context.fillStyle = "#dc2626";
    context.fillRect(72, 60, 128, 180);
    context.fillStyle = "#2563eb";
    context.fillRect(200, 60, 128, 180);
    return canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
  });
  return Buffer.from(base64, "base64");
}
