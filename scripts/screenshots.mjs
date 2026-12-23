// Regenerates the README screenshots from a running server, with real data.
//
//   npm run build && npm start        # in one terminal
//   npm run screenshots               # in another; add names to limit: home trip
//
// Set PLAYWRIGHT_CHROMIUM_PATH to use a browser Playwright did not install.
// docs/screenshots/ai-summary-*.webp come from the end-to-end tests instead
// (npm run screenshots:ai), because it needs an AI provider.
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const BASE = process.env.SCREENSHOT_URL ?? "http://127.0.0.1:3000";
const OUT = "docs/screenshots";
const JERUSALEM = { latitude: 31.7779, longitude: 35.2153 };

const place = (lat, lon, label) => `/?lat=${lat}&lon=${lon}&label=${encodeURIComponent(label)}`;
const trip = (from, to, a, b) =>
  `/?from=${from}&to=${to}&fromLabel=${encodeURIComponent(a)}&toLabel=${encodeURIComponent(b)}`;

/**
 * `ready` is a test id that must be visible, `card` crops to one card and
 * `scrollTo` brings a card to the top of the window.
 */
const SHOTS = [
  { name: "home-en", locale: "en", timezoneId: "Europe/Helsinki", path: "/", ready: "home-today" },
  { name: "home-he", locale: "he", geolocation: JERUSALEM, path: "/", ready: "home-today" },
  {
    name: "parking-en",
    locale: "en",
    path: place(31.7779, 35.2153, "King George Street, Jerusalem"),
    ready: "parking-list",
    scrollTo: "#parking",
  },
  {
    name: "parking-he",
    locale: "he",
    path: place(31.7779, 35.2153, "רחוב המלך ג׳ורג׳, ירושלים"),
    ready: "parking-list",
    scrollTo: "#parking",
  },
  {
    name: "trip-en",
    locale: "en",
    path: trip("31.7833,35.2186", "32.0743,34.7918", "Jerusalem", "Tel Aviv"),
    ready: "trip-weather",
  },
  {
    name: "trip-he",
    locale: "he",
    path: trip("31.7833,35.2186", "32.0743,34.7918", "ירושלים", "תל אביב"),
    ready: "trip-weather",
  },
  {
    name: "route-cameras",
    locale: "en",
    path: trip("60.1699,24.9384", "61.4978,23.7610", "Helsinki", "Tampere"),
    ready: "trip-cameras",
    card: "#trip-cameras",
  },
  {
    name: "photos",
    locale: "en",
    path: place(31.7779, 35.2153, "King George Street, Jerusalem"),
    ready: "photos",
    card: "#photos",
  },
];

const proxy = process.env.HTTPS_PROXY;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  ...(proxy ? { proxy: { server: proxy, bypass: "127.0.0.1,localhost" } } : {}),
});
await mkdir(OUT, { recursive: true });

/** Loads the page, reloading a few times when a public source fails. */
async function load(page, shot) {
  for (let attempt = 1; ; attempt++) {
    await page.goto(BASE + shot.path);
    try {
      return await page.getByTestId(shot.ready).waitFor({ timeout: 12_000 });
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
}

async function capture(shot) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 860 },
    deviceScaleFactor: 1.5,
    colorScheme: "light",
    timezoneId: shot.timezoneId ?? "Asia/Jerusalem",
    ...(shot.geolocation ? { geolocation: shot.geolocation, permissions: ["geolocation"] } : {}),
  });
  await context.addCookies([{ name: "locale", value: shot.locale, url: BASE }]);
  const page = await context.newPage();
  try {
    await load(page, shot);
    // Map tiles, live images and fly-to animations.
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => undefined);
    if (shot.scrollTo) {
      await page.locator(shot.scrollTo).evaluate((card) => {
        window.scrollTo(0, card.getBoundingClientRect().top + window.scrollY - 16);
      });
    }
    await page.waitForTimeout(2_000);
    const png = shot.card
      ? await page.locator(shot.card).screenshot()
      : await page.screenshot({ animations: "disabled" });
    await sharp(png).webp({ quality: 84 }).toFile(`${OUT}/${shot.name}.webp`);
    console.log(`✓ ${shot.name}`);
  } catch (error) {
    console.error(`✗ ${shot.name}: ${String(error.message).split("\n")[0]}`);
    process.exitCode = 1;
  } finally {
    await context.close();
  }
}

const only = process.argv.slice(2);
const wanted = SHOTS.filter((s) => only.length === 0 || only.some((o) => s.name.startsWith(o)));
// One at a time: the public services behind the app ask for gentle use.
for (const shot of wanted) await capture(shot);
await browser.close();
