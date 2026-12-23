import type { Locator } from "@playwright/test";
import sharp from "sharp";

/**
 * Saves a card as a README screenshot when SCREENSHOTS=1. Only for cards that
 * need an API key; everything else is captured with real data by
 * scripts/screenshots.mjs.
 */
export async function snapCard(card: Locator, name: string) {
  if (process.env.SCREENSHOTS !== "1") return;
  await sharp(await card.screenshot())
    .webp({ quality: 88 })
    .toFile(`docs/screenshots/${name}.webp`);
}
