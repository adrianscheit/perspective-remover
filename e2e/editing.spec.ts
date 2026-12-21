import { expect, test } from "@playwright/test";
import { applyTransform, loadMockPhoto } from "./utils";

test("selects and nudges a corner with the keyboard", async ({ page }) => {
  await loadMockPhoto(page);
  await page.locator("#sourceCanvas").focus();
  await page.keyboard.press("2");
  await expect(page.locator("#status")).toContainText("Corner 2 selected");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Escape");
  await expect(page.locator("#status")).toContainText("Selection cleared.");
});

test("returns to the corner stage with Edit corners", async ({ page }) => {
  await loadMockPhoto(page);
  await applyTransform(page, "user-provided", 2);
  await page.locator("#backButton").click();
  await expect(page.locator("#stageCorners")).toBeVisible();
  await expect(page.locator("#stageCrop")).toBeHidden();
  await expect(page.locator("#status")).toContainText("Adjust the corners");
  await page.locator("#applyButton").click();
  await expect(page.locator("#stageCrop")).toBeVisible();
});
