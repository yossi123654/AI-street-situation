import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CameraRegistry } from "@/services/CameraRegistry";
import { ParkingService } from "@/services/ParkingService";
import { SituationService } from "@/services/SituationService";
import { SituationSummaryService } from "@/services/SituationSummaryService";
import { TripService } from "@/services/TripService";
import type { VisionAnalyzer } from "@/services/VisionAnalyzer";
import { jsonResponse, mockFetch, withEnv } from "./helpers";

let restore: (() => void) | undefined;
beforeEach(() => {
  // Summaries are cached per 5-minute bucket: a fixed clock keeps each test in one bucket.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-01T10:01:00Z") });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  restore?.();
  restore = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const ENV = {
  OLLAMA_URL: "https://ollama.example.org",
  OSRM_URL: "https://osrm.example.org/routed-car",
  OPEN_METEO_URL: "https://meteo.example.org",
  OVERPASS_URLS: "https://overpass.example.org/api/interpreter",
  OSM_EXTRACT_DIR: "tests/fixtures/no-osm-extract",
};

/** Mocks every upstream; hosts in `down` answer 503. The AI replies "text 1", "text 2", … */
function mockUpstreams(down: Set<string>) {
  const prompts: string[] = [];
  mockFetch((url, init) => {
    if (down.has(url.hostname)) return new Response("down", { status: 503 });
    switch (url.hostname) {
      case "ollama.example.org":
        prompts.push(String(init?.body));
        return jsonResponse({ message: { content: `text ${prompts.length}` } });
      case "osrm.example.org":
        return jsonResponse({
          code: "Ok",
          routes: [
            {
              distance: 33_000,
              duration: 1800,
              geometry: {
                type: "LineString",
                coordinates: [
                  [35, 31],
                  [35, 31.3],
                ],
              },
              legs: [{ steps: [] }],
            },
          ],
        });
      case "meteo.example.org": {
        const time = new Date().toISOString().slice(0, 16);
        const place = {
          current: { time, temperature_2m: 20, weather_code: 0, is_day: 1 },
          hourly: { time: [time], temperature_2m: [20], weather_code: [0], is_day: [1] },
        };
        const n = url.searchParams.get("latitude")!.split(",").length;
        return jsonResponse(n > 1 ? Array.from({ length: n }, () => place) : place);
      }
      case "overpass.example.org":
        return jsonResponse({ elements: [] });
      default:
        throw new Error(`unexpected ${url.href}`);
    }
  });
  return prompts;
}

function createSummary() {
  const cameras = {
    findNear: async () => ({ cameras: [], errors: [] }),
    listAll: async () => ({ cameras: [], errors: [] }),
  } as unknown as CameraRegistry;
  const parking = new ParkingService();
  return new SituationSummaryService(
    new SituationService(cameras),
    cameras,
    {} as VisionAnalyzer,
    parking,
    new TripService(parking, cameras),
  );
}

describe.each([
  [
    "trip briefing",
    (s: SituationSummaryService) =>
      s.summarizeTrip({ lat: 31, lon: 35 }, { lat: 31.3, lon: 35 }, "en"),
  ],
  ["location summary", (s: SituationSummaryService) => s.summarize({ lat: 31.5, lon: 35.5 }, "en")],
] as const)("%s cache", (_name, summarize) => {
  it.each([["meteo.example.org"], ["overpass.example.org"]])(
    "is written again once %s recovers, then kept",
    async (host) => {
      restore = withEnv(ENV);
      const down = new Set([host]);
      const prompts = mockUpstreams(down);
      const service = createSummary();

      // Concurrent requests share one AI call, even while a source is failing.
      const [first, shared] = await Promise.all([summarize(service), summarize(service)]);
      expect([first.text, shared.text]).toEqual(["text 1", "text 1"]);

      down.clear();
      expect((await summarize(service)).text).toBe("text 2");
      expect(prompts[1]).not.toBe(prompts[0]);

      // Traffic and incidents are not configured, which does not prevent caching.
      expect((await summarize(service)).text).toBe("text 2");
      expect(prompts).toHaveLength(2);
    },
  );
});

it("does not plan the trip again to look up stops while a source is failing", async () => {
  restore = withEnv(ENV);
  const down = new Set(["meteo.example.org"]);
  mockUpstreams(down);
  await createSummary().summarizeTrip({ lat: 31, lon: 35 }, { lat: 31.3, lon: 35 }, "en");
  const hosts = vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)).hostname);
  expect(hosts.filter((host) => host === "meteo.example.org")).toHaveLength(1);
  expect(hosts.filter((host) => host === "osrm.example.org")).toHaveLength(1);
});
