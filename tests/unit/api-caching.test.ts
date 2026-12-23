import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getArea } from "@/app/api/area/route";
import { GET as getParking } from "@/app/api/parking/route";
import { GET as getPhotos } from "@/app/api/photos/route";
import { GET as getStops } from "@/app/api/trip/stops/route";
import { json } from "@/lib/api";
import { hasErroredSection } from "@/lib/sections";
import { jsonResponse, mockFetch, withEnv } from "./helpers";

const globals = globalThis as Record<string, unknown>;

/** Route handlers use process-wide services and rate limiters; start each test with new ones. */
function resetGlobals() {
  delete globals.__streetServices;
  delete globals.__streetLimiter;
  delete globals.__streetGlobalLimiter;
}

let restore: (() => void) | undefined;
beforeEach(() => {
  resetGlobals();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  restore?.();
  restore = undefined;
  resetGlobals();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ENV = {
  CAMERA_DATA_DIR: "tests/fixtures/empty-cameras",
  OSM_EXTRACT_DIR: "tests/fixtures/no-osm-extract",
  OPEN_METEO_URL: "https://meteo.example.org",
  OSRM_URL: "https://osrm.example.org/routed-car",
  OVERPASS_URLS: "https://overpass.example.org/api/interpreter",
  PANORAMAX_URL: "https://pnx-api.example.org",
  WIKIMEDIA_COMMONS_ENABLED: "false",
};

const down = () => new Response("down", { status: 503 });
const cacheControl = (response: Response) => response.headers.get("cache-control");
const request = (path: string) => new NextRequest(`http://localhost${path}`);

const AREA = "/api/area?lat=31.78&lon=35.22";
const PHOTOS = "/api/photos?lat=31.7833&lon=35.2186";
const PARKING = "/api/parking?lat=31.7833&lon=35.2186";
const STOPS = "/api/trip/stops?from=31,35&to=31.3,35&lang=en";

describe("hasErroredSection", () => {
  const ok = { status: "ok", data: [], freshness: "unknown", sources: [] };

  it("finds an errored section in the response or as the response", () => {
    const errored = { status: "unavailable", reason: "error", message: "HTTP 503" };
    expect(hasErroredSection(errored)).toBe(true);
    expect(hasErroredSection({ point: { lat: 1, lon: 2 }, weather: ok, today: errored })).toBe(
      true,
    );
  });

  it("does not count the lasting reasons", () => {
    for (const reason of ["not_configured", "no_data", "not_live"]) {
      const section = { status: "unavailable", reason };
      expect(hasErroredSection(section)).toBe(false);
      expect(hasErroredSection({ weather: ok, today: section, place: null })).toBe(false);
      expect(cacheControl(json(section, { maxAge: 300 }))).toBe("private, max-age=300");
    }
  });
});

describe("Cache-Control of section responses", () => {
  it("does not let the browser cache an area summary with a failed section", async () => {
    restore = withEnv(ENV);
    let weatherUp = false;
    const now = new Date().toISOString();
    mockFetch((url) => {
      if (url.hostname !== "meteo.example.org") throw new Error(`unexpected ${url.href}`);
      if (!weatherUp) return down();
      return jsonResponse({
        current: { time: now.slice(0, 16), temperature_2m: 20, weather_code: 0, is_day: 1 },
        daily: {
          time: [now.slice(0, 10)],
          temperature_2m_max: [25],
          temperature_2m_min: [15],
          weather_code: [0],
        },
      });
    });

    const failed = await getArea(request(AREA), undefined);
    expect(await failed.json()).toMatchObject({
      weather: { status: "unavailable", reason: "error" },
    });
    expect(cacheControl(failed)).toBe("no-store");

    weatherUp = true;
    const good = await getArea(request(AREA), undefined);
    expect(await good.json()).toMatchObject({
      weather: { status: "ok" },
      today: { status: "ok" },
    });
    expect(cacheControl(good)).toBe("private, max-age=300");
  });

  it("does not let the browser cache failed photos", async () => {
    restore = withEnv(ENV);
    mockFetch(down);
    const failed = await getPhotos(request(PHOTOS), undefined);
    expect(await failed.json()).toMatchObject({ status: "unavailable", reason: "error" });
    expect(cacheControl(failed)).toBe("no-store");

    mockFetch(() => jsonResponse({ features: [] }));
    const good = await getPhotos(request(PHOTOS), undefined);
    expect(await good.json()).toMatchObject({ status: "ok" });
    expect(cacheControl(good)).toBe("private, max-age=600");
  });

  it("does not let the browser cache failed parking, but does when parking is off", async () => {
    restore = withEnv(ENV);
    mockFetch(down);
    const failed = await getParking(request(PARKING), undefined);
    expect(await failed.json()).toMatchObject({ status: "unavailable", reason: "error" });
    expect(cacheControl(failed)).toBe("no-store");

    mockFetch(() => jsonResponse({ elements: [] }));
    const good = await getParking(request(PARKING), undefined);
    expect(await good.json()).toMatchObject({ status: "ok" });
    expect(cacheControl(good)).toBe("private, max-age=300");

    restore();
    restore = withEnv({ ...ENV, PARKING_ENABLED: "false" });
    const off = await getParking(request(PARKING), undefined);
    expect(await off.json()).toEqual({ status: "unavailable", reason: "not_configured" });
    expect(cacheControl(off)).toBe("private, max-age=300");
  });

  it("does not let the browser cache failed trip stops", async () => {
    restore = withEnv(ENV);
    mockFetch((url) => {
      if (url.hostname !== "osrm.example.org") return down();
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
    });
    const failed = await getStops(request(STOPS), undefined);
    expect(await failed.json()).toMatchObject({ status: "unavailable", reason: "error" });
    expect(cacheControl(failed)).toBe("no-store");
  });
});
