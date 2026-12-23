import { afterEach, describe, expect, it, vi } from "vitest";
import { parseEndpoint } from "@/lib/api";
import { getConfig } from "@/lib/config";
import {
  cumulativeDistances,
  interpolateAlong,
  lineBounds,
  nearestOnLine,
  nearestVertex,
  sampleIndexes,
  thinLine,
} from "@/lib/routeGeometry";
import type { Camera, Route, Section, TripReport, TripStop } from "@/lib/types";
import { getProvider } from "@/providers/registry";
import { majorSteps, osrm, stepLabel } from "@/providers/routing/osrm";
import { stepsFromInstructions, tomtomRouting } from "@/providers/routing/tomtom";
import { elementToStop, overpassStops } from "@/providers/stops/overpass";
import { nearestHourIndex, openMeteo } from "@/providers/weather/openMeteo";
import type { CameraRegistry } from "@/services/CameraRegistry";
import { collapseToSettlement } from "@/services/LocationService";
import { ParkingService } from "@/services/ParkingService";
import { SituationSummaryService, buildTripFacts } from "@/services/SituationSummaryService";
import { TripService, assessTrip, etaOffsetAt, roadAt, spreadEvenly } from "@/services/TripService";
import { jsonResponse, mockFetch, withEnv } from "./helpers";

let restore: (() => void) | undefined;
afterEach(() => {
  restore?.();
  restore = undefined;
  vi.unstubAllGlobals();
});

const JERUSALEM = { lat: 31.7833, lon: 35.2186 };
const TEL_AVIV = { lat: 32.0853, lon: 34.7818 };

/** A straight 4-point line of roughly 3 × 11.1 km. */
const line: Array<[number, number]> = [
  [31.0, 35.0],
  [31.1, 35.0],
  [31.2, 35.0],
  [31.3, 35.0],
];

describe("route geometry", () => {
  it("accumulates distances and samples evenly", () => {
    const cum = cumulativeDistances(line);
    expect(cum[0]).toBe(0);
    expect(cum[3]).toBeCloseTo(33_358, -2);
    expect(sampleIndexes(cum, { everyM: 10_000, max: 10 })).toEqual([0, 1, 2, 3]);
    expect(sampleIndexes(cum, { everyM: 1000, max: 2 })).toEqual([0, 3]);
    expect(sampleIndexes([0], { everyM: 1000, max: 5 })).toEqual([0]);
  });

  it("interpolates values along the line", () => {
    const cum = cumulativeDistances(line);
    const values = [0, 600, 1200, 1800];
    expect(interpolateAlong(cum, values, 0)).toBe(0);
    expect(interpolateAlong(cum, values, cum[3]!)).toBe(1800);
    expect(interpolateAlong(cum, values, cum[1]! / 2)).toBeCloseTo(300, 0);
  });

  it("finds the nearest vertex, bounds and thins long lines", () => {
    expect(nearestVertex(line, { lat: 31.19, lon: 35.01 }).index).toBe(2);
    expect(nearestVertex(line, { lat: 40, lon: 40 }).index).toBe(-1);
    const [s, w, n, e] = lineBounds(line, 1000);
    expect(s).toBeLessThan(31);
    expect(n).toBeGreaterThan(31.3);
    expect(w).toBeLessThan(35);
    expect(e).toBeGreaterThan(35);
    const long = Array.from({ length: 500 }, (_, i) => [31 + i / 1000, 35] as [number, number]);
    const thin = thinLine(long, 80);
    expect(thin.length).toBeLessThanOrEqual(81);
    expect(thin[thin.length - 1]).toEqual(long[499]);
  });
});

describe("OSRM provider", () => {
  it("labels and merges steps by road number", () => {
    expect(stepLabel({ ref: "1", name: "כביש ירושלים תל אביב" })).toBe("1 · כביש ירושלים תל אביב");
    expect(stepLabel({ ref: "1;2", name: "" })).toBe("1");
    expect(stepLabel({ name: "Jaffa" })).toBe("Jaffa");
    const steps = majorSteps(
      [
        { name: "Local", distance: 300, duration: 60 },
        { ref: "443", name: "A", distance: 2000, duration: 100 },
        { ref: "443", name: "B", distance: 3000, duration: 150 },
        { ref: "1", name: "C", distance: 500, duration: 30 },
        { ref: "20", name: "Ayalon", distance: 4000, duration: 200 },
      ],
      1500,
    );
    expect(steps).toEqual([
      { name: "443 · A", distanceAlongM: 300, distanceM: 5000, durationS: 250 },
      { name: "20 · Ayalon", distanceAlongM: 5800, distanceM: 4000, durationS: 200 },
    ]);
  });

  it("calls the route endpoint and maps the response", async () => {
    restore = withEnv({ OSRM_URL: "https://osrm.example.org/routed-car" });
    mockFetch((url) => {
      expect(url.pathname).toBe(
        "/routed-car/route/v1/driving/35.218600,31.783300;34.781800,32.085300",
      );
      expect(url.searchParams.get("geometries")).toBe("geojson");
      return jsonResponse({
        code: "Ok",
        routes: [
          {
            distance: 66_100,
            duration: 3540,
            geometry: {
              type: "LineString",
              coordinates: [
                [35.2186, 31.7833],
                [35.0, 31.9],
                [34.7818, 32.0853],
              ],
            },
            legs: [
              {
                steps: [
                  {
                    ref: "1",
                    name: "Hwy",
                    distance: 60_000,
                    duration: 3000,
                    maneuver: { type: "depart" },
                  },
                ],
                annotation: { duration: [1800, 1740] },
              },
            ],
          },
        ],
      });
    });
    const route = await osrm.create(getConfig()).route(JERUSALEM, TEL_AVIV, "car", "he");
    expect(route).toMatchObject({
      distanceM: 66_100,
      durationS: 3540,
      trafficAware: false,
      roads: ["1 · Hwy"],
    });
    expect(route.geometry[0]).toEqual([31.7833, 35.2186]);
    expect(route.cumulativeDurationS).toEqual([0, 1800, 3540]);
  });

  it("surfaces OSRM error codes", async () => {
    restore = withEnv({ OSRM_URL: "https://osrm.example.org/routed-car" });
    mockFetch(() => jsonResponse({ code: "NoRoute", message: "Impossible route." }));
    await expect(osrm.create(getConfig()).route(JERUSALEM, TEL_AVIV, "car", "en")).rejects.toThrow(
      /NoRoute/,
    );
  });
});

describe("TomTom routing provider", () => {
  it("maps traffic sections, delay and progress", async () => {
    restore = withEnv({ TOMTOM_API_KEY: "k", TOMTOM_URL: "https://tt.example.org" });
    mockFetch((url) => {
      expect(url.pathname).toBe(
        "/routing/1/calculateRoute/31.783300,35.218600:32.085300,34.781800/json",
      );
      expect(url.searchParams.get("traffic")).toBe("true");
      expect(url.searchParams.get("sectionType")).toBe("traffic");
      return jsonResponse({
        routes: [
          {
            summary: {
              lengthInMeters: 66_000,
              travelTimeInSeconds: 4200,
              trafficDelayInSeconds: 600,
              noTrafficTravelTimeInSeconds: 3600,
              departureTime: "2026-10-20T08:00:00+03:00",
            },
            legs: [
              {
                points: [
                  { latitude: 31.78, longitude: 35.21 },
                  { latitude: 31.9, longitude: 35.0 },
                  { latitude: 32.0, longitude: 34.85 },
                  { latitude: 32.08, longitude: 34.78 },
                ],
              },
            ],
            sections: [
              {
                sectionType: "TRAFFIC",
                startPointIndex: 1,
                endPointIndex: 2,
                simpleCategory: "JAM",
                effectiveSpeedInKmh: 25,
                delayInSeconds: 540,
                magnitudeOfDelay: 3,
              },
            ],
            guidance: {
              instructions: [
                {
                  routeOffsetInMeters: 0,
                  travelTimeInSeconds: 0,
                  street: "Begin",
                  roadNumbers: ["1"],
                },
                {
                  routeOffsetInMeters: 50_000,
                  travelTimeInSeconds: 3000,
                  street: "Ayalon",
                  roadNumbers: ["20"],
                },
              ],
            },
            progress: [
              { pointIndex: 0, travelTimeInSeconds: 0, distanceInMeters: 0 },
              { pointIndex: 3, travelTimeInSeconds: 4200, distanceInMeters: 66_000 },
            ],
          },
        ],
      });
    });
    const route = await tomtomRouting.create(getConfig()).route(JERUSALEM, TEL_AVIV, "car", "en");
    expect(route).toMatchObject({
      distanceM: 66_000,
      durationS: 4200,
      trafficAware: true,
      trafficDelayS: 600,
      noTrafficDurationS: 3600,
    });
    expect(route.trafficSections).toHaveLength(1);
    expect(route.trafficSections![0]).toMatchObject({
      category: "jam",
      severity: "major",
      effectiveSpeedKmh: 25,
      delayS: 540,
      startIndex: 1,
      endIndex: 2,
    });
    expect(route.trafficSections![0]!.lengthM).toBeGreaterThan(10_000);
    expect(route.steps.map((s) => s.name)).toEqual(["1 · Begin", "20 · Ayalon"]);
    expect(route.cumulativeDurationS).toHaveLength(4);
    expect(route.cumulativeDurationS![3]).toBe(4200);
  });

  it("merges instructions on the same road number", () => {
    const steps = stepsFromInstructions(
      [
        { routeOffsetInMeters: 0, travelTimeInSeconds: 0, street: "A", roadNumbers: ["443"] },
        { routeOffsetInMeters: 2000, travelTimeInSeconds: 100, street: "B", roadNumbers: ["443"] },
        { routeOffsetInMeters: 9000, travelTimeInSeconds: 400, street: "C" },
      ],
      10_000,
      500,
    );
    expect(steps).toEqual([
      { name: "443 · A", distanceAlongM: 0, distanceM: 9000, durationS: 400 },
    ]);
  });
});

describe("Open-Meteo forecastAt", () => {
  it("uses current conditions for soon and the hourly slot for later", async () => {
    restore = withEnv({ OPEN_METEO_URL: "https://meteo.example.org" });
    const now = Date.now();
    const hour = (offset: number) =>
      new Date(Math.floor(now / 3_600_000) * 3_600_000 + offset * 3_600_000)
        .toISOString()
        .slice(0, 16);
    const body = (temp: number) => ({
      current: {
        time: hour(0),
        temperature_2m: temp,
        weather_code: 1,
        precipitation: 0,
        wind_speed_10m: 5,
        visibility: 20_000,
        is_day: 1,
      },
      hourly: {
        time: [hour(0), hour(1), hour(2)],
        temperature_2m: [temp, temp + 1, temp + 2],
        weather_code: [1, 2, 3],
        precipitation: [0, 0.5, 1],
        wind_speed_10m: [5, 6, 7],
        visibility: [20_000, 15_000, 10_000],
        is_day: [1, 1, 0],
      },
    });
    mockFetch((url) => {
      expect(url.searchParams.get("latitude")).toBe("31.000,32.000");
      expect(url.searchParams.get("hourly")).toContain("temperature_2m");
      return jsonResponse([body(10), body(20)]);
    });
    const result = await openMeteo.create(getConfig()).forecastAt!([
      { lat: 31, lon: 35, at: new Date(now + 5 * 60_000) },
      { lat: 32, lon: 35, at: new Date(now + 2 * 3_600_000) },
    ]);
    expect(result[0]).toMatchObject({ kind: "current", temperatureC: 10 });
    expect(result[1]!.kind).toBe("forecast");
    expect(result[1]!.temperatureC).toBeGreaterThanOrEqual(21);
    expect(
      nearestHourIndex(["2026-10-20T08:00", "2026-10-20T09:00"], new Date("2026-10-20T08:40:00Z")),
    ).toBe(1);
  });
});

describe("stops", () => {
  const cum = cumulativeDistances(line);
  it("maps fuel stations and rest areas with facilities and distance along the route", () => {
    const stop = elementToStop(
      {
        type: "node",
        id: 1,
        lat: 31.1005,
        lon: 35.001,
        tags: {
          amenity: "fuel",
          brand: "Paz",
          toilets: "yes",
          shop: "convenience",
          opening_hours: "24/7",
        },
      },
      line,
      cum,
    );
    expect(stop).toMatchObject({
      kind: "fuel",
      brand: "Paz",
      openingHours: "24/7",
      facilities: ["toilets", "shop"],
    });
    expect(stop!.distanceAlongM).toBeCloseTo(cum[1]!, -2);
    expect(stop!.detourM).toBeLessThan(200);
    expect(
      elementToStop(
        { type: "way", id: 2, center: { lat: 31.2, lon: 35 }, tags: { highway: "rest_area" } },
        line,
        cum,
      )?.kind,
    ).toBe("rest_area");
    expect(
      elementToStop(
        { type: "node", id: 3, lat: 31.2, lon: 35, tags: { amenity: "fuel", access: "private" } },
        line,
        cum,
      ),
    ).toBeNull();
    expect(
      elementToStop(
        { type: "node", id: 4, lat: 31.2, lon: 35, tags: { amenity: "cafe" } },
        line,
        cum,
      ),
    ).toBeNull();
  });

  it("queries a thinned corridor", async () => {
    restore = withEnv({ OVERPASS_URLS: "https://overpass.example.org/api/interpreter" });
    mockFetch(async (_url, init) => {
      const ql = new URLSearchParams(String(init?.body)).get("data")!;
      expect(ql).toContain('["amenity"="fuel"](around:400,');
      expect(ql).toContain("rest_area|services");
      return jsonResponse({
        elements: [
          { type: "node", id: 9, lat: 31.1, lon: 35, tags: { amenity: "charging_station" } },
        ],
      });
    });
    const stops = await overpassStops.create(getConfig()).stopsAlong(line, 400);
    expect(stops).toHaveLength(1);
    expect(stops[0]!.kind).toBe("charging");
  });
});

describe("TripService helpers", () => {
  const route: Route = {
    geometry: line,
    distanceM: 33_000,
    durationS: 1800,
    trafficAware: false,
    roads: ["1 · Hwy"],
    steps: [{ name: "1 · Hwy", distanceAlongM: 5000, distanceM: 20_000, durationS: 1000 }],
    source: { providerId: "osrm", name: "OSRM", attribution: "", fetchedAt: "" },
  };
  it("looks up the road at a distance and the ETA offset", () => {
    expect(roadAt(route, 10_000)).toBe("1 · Hwy");
    expect(roadAt(route, 1000)).toBeUndefined();
    const cum = cumulativeDistances(line);
    expect(etaOffsetAt(route, cum, 16_500)).toBeCloseTo(900, 0);
    const timed = { ...route, cumulativeDurationS: [0, 100, 200, 1800] };
    expect(etaOffsetAt(timed, cum, cum[1]!)).toBe(100);
  });

  it("assesses missing data and confidence", () => {
    const ok = { status: "ok", data: [], freshness: "live", sources: [] } as unknown as never;
    const off = { status: "unavailable", reason: "not_configured" } as unknown as never;
    expect(
      assessTrip({
        route: off,
        weatherAlong: ok,
        trafficAlong: ok,
        incidents: ok,
        destinationParking: ok,
      }),
    ).toEqual({ missing: ["route"], confidence: "low" });
    expect(
      assessTrip({
        route: ok,
        weatherAlong: ok,
        trafficAlong: off,
        incidents: off,
        destinationParking: ok,
      }),
    ).toEqual({ missing: ["traffic", "incidents"], confidence: "medium" });
    expect(
      assessTrip({
        route: ok,
        weatherAlong: ok,
        trafficAlong: ok,
        incidents: ok,
        destinationParking: ok,
      }).confidence,
    ).toBe("high");
  });
});

describe("TripService.plan", () => {
  it("plans a trip with OSRM and Open-Meteo and rejects trivial or too-long trips", async () => {
    restore = withEnv({
      OSRM_URL: "https://osrm.example.org/routed-car",
      OPEN_METEO_URL: "https://meteo.example.org",
      PARKING_ENABLED: "false",
      TRIP_MAX_DISTANCE_KM: "100",
    });
    mockFetch((url) => {
      if (url.hostname === "osrm.example.org") {
        return jsonResponse({
          code: "Ok",
          routes: [
            {
              distance: 33_000,
              duration: 1800,
              geometry: { type: "LineString", coordinates: line.map(([lat, lon]) => [lon, lat]) },
              legs: [{ steps: [{ ref: "1", name: "Hwy", distance: 33_000, duration: 1800 }] }],
            },
          ],
        });
      }
      if (url.hostname === "meteo.example.org") {
        const n = url.searchParams.get("latitude")!.split(",").length;
        const t = new Date().toISOString().slice(0, 16);
        return jsonResponse(
          Array.from({ length: n }, () => ({
            current: { time: t, temperature_2m: 20, weather_code: 0, is_day: 1 },
            hourly: { time: [t], temperature_2m: [20], weather_code: [0], is_day: [1] },
          })),
        );
      }
      throw new Error(`unexpected ${url.href}`);
    });
    const service = new TripService(new ParkingService());
    const report = await service.plan(
      { lat: 31, lon: 35, label: "A" },
      { lat: 31.3, lon: 35, label: "B" },
      "en",
    );
    expect(report.route.status).toBe("ok");
    expect(report.weatherAlong.status).toBe("ok");
    if (report.weatherAlong.status === "ok") {
      expect(report.weatherAlong.data.length).toBeGreaterThanOrEqual(2);
      expect(report.weatherAlong.data[0]!.temperatureC).toBe(20);
      expect(report.weatherAlong.data.at(-1)!.distanceAlongM).toBeGreaterThan(30_000);
    }
    expect(report.trafficAlong).toEqual({ status: "unavailable", reason: "not_configured" });
    expect(report.destinationParking).toEqual({ status: "unavailable", reason: "not_configured" });
    expect(report.missing).toContain("traffic");

    await expect(
      service.plan({ lat: 31, lon: 35 }, { lat: 31.0001, lon: 35 }, "en"),
    ).rejects.toThrow(/same place/);
    await expect(service.plan({ lat: 31, lon: 35 }, { lat: 33, lon: 35 }, "en")).rejects.toThrow(
      /longer than/,
    );
    expect(getProvider("routing")?.def.id).toBe("osrm");
  });

  it("retries a failed section on the next plan, then keeps the complete report", async () => {
    restore = withEnv({
      OSRM_URL: "https://osrm.example.org/routed-car",
      OPEN_METEO_URL: "https://meteo.example.org",
      PARKING_ENABLED: "false",
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const calls = { route: 0, weather: 0 };
    mockFetch((url) => {
      if (url.hostname === "osrm.example.org") {
        calls.route++;
        return jsonResponse({
          code: "Ok",
          routes: [
            {
              distance: 33_000,
              duration: 1800,
              geometry: { type: "LineString", coordinates: line.map(([lat, lon]) => [lon, lat]) },
              legs: [{ steps: [] }],
            },
          ],
        });
      }
      if (url.hostname === "meteo.example.org") {
        calls.weather++;
        if (calls.weather === 1) return new Response("down", { status: 503 });
        const n = url.searchParams.get("latitude")!.split(",").length;
        const t = new Date().toISOString().slice(0, 16);
        return jsonResponse(
          Array.from({ length: n }, () => ({
            current: { time: t, temperature_2m: 20, weather_code: 0, is_day: 1 },
            hourly: { time: [t], temperature_2m: [20], weather_code: [0], is_day: [1] },
          })),
        );
      }
      throw new Error(`unexpected ${url.href}`);
    });
    const service = new TripService(new ParkingService());
    const plan = () => service.plan({ lat: 31, lon: 35 }, { lat: 31.3, lon: 35 }, "en");

    // Concurrent requests still share one computation, even when it fails.
    const [first, shared] = await Promise.all([plan(), plan()]);
    expect(first.weatherAlong).toMatchObject({ status: "unavailable", reason: "error" });
    expect(shared.generatedAt).toBe(first.generatedAt);
    expect(calls).toEqual({ route: 1, weather: 1 });

    const second = await plan();
    expect(second.weatherAlong.status).toBe("ok");
    expect(second.missing).not.toContain("weather");
    // The route has its own cache, so the retry does not fetch it again.
    expect(calls).toEqual({ route: 1, weather: 2 });

    // Unconfigured traffic and parking do not stop the report from being cached.
    expect(second.trafficAlong).toEqual({ status: "unavailable", reason: "not_configured" });
    await plan();
    expect(calls).toEqual({ route: 1, weather: 2 });
    warn.mockRestore();
  });

  it("prefers TomTom routing when keyed, unless ROUTING_PROVIDER says otherwise", () => {
    restore = withEnv({ TOMTOM_API_KEY: "k" });
    expect(getProvider("routing")?.def.id).toBe("tomtom");
    restore();
    restore = withEnv({ TOMTOM_API_KEY: "k", ROUTING_PROVIDER: "osrm" });
    expect(getProvider("routing")?.def.id).toBe("osrm");
  });
});

describe("trip facts and parsing", () => {
  it("builds facts that say whether the ETA includes traffic", () => {
    const report = {
      from: { lat: 1, lon: 2, label: "A" },
      to: { lat: 3, lon: 4, label: "B" },
      mode: "car",
      generatedAt: "",
      departureTime: "2026-10-20T08:00:00Z",
      route: {
        status: "ok",
        freshness: "unknown",
        sources: [],
        data: {
          distanceM: 66_100,
          durationS: 3540,
          trafficAware: false,
          roads: ["1"],
          steps: [],
          geometry: [],
          source: { providerId: "osrm", name: "OSRM", attribution: "", fetchedAt: "" },
        },
      },
      weatherAlong: { status: "unavailable", reason: "error" },
      trafficAlong: { status: "unavailable", reason: "not_configured" },
      incidents: { status: "unavailable", reason: "not_configured" },
      destinationParking: { status: "unavailable", reason: "error" },
      missing: ["weather", "traffic", "incidents", "parking"],
      confidence: "low",
    } as unknown as TripReport;
    const stops = {
      status: "ok",
      freshness: "unknown",
      sources: [],
      data: [
        {
          id: "s",
          kind: "fuel",
          lat: 0,
          lon: 0,
          distanceAlongM: 12_000,
          detourM: 10,
          facilities: ["toilets"],
        },
      ],
    } as unknown as Section<TripStop[]>;
    const facts = buildTripFacts(report, stops);
    expect(facts.route).toMatchObject({
      distanceKm: 66.1,
      travelTimeMinutes: 59,
      includesLiveTraffic: false,
    });
    expect(facts.placesToStop).toMatchObject({ count: 1 });
    expect(facts.weatherAlongTheWay).toEqual({ missing: "error" });
  });

  it("parses lat,lon endpoints and rejects bad input", () => {
    const params = new URLSearchParams({ from: "31.78,35.21", fromLabel: "Jerusalem" });
    expect(parseEndpoint(params, "from")).toEqual({ lat: 31.78, lon: 35.21, label: "Jerusalem" });
    expect(() => parseEndpoint(new URLSearchParams({ to: "x" }), "to")).toThrow(/lat,lon/);
    expect(() => parseEndpoint(new URLSearchParams({ to: "95,10" }), "to")).toThrow(/valid/);
  });

  it("collapses a city and places inside it to the city", () => {
    const city = {
      id: "c",
      label: "Jerusalem",
      lat: 31.78,
      lon: 35.22,
      kind: "city",
      bbox: [31.7, 35.1, 31.9, 35.3] as [number, number, number, number],
      source: { providerId: "x", name: "", attribution: "", fetchedAt: "" },
    };
    const { bbox: _cityBox, ...withoutBox } = city;
    void _cityBox;
    const inside = {
      ...withoutBox,
      id: "n",
      label: "Geula, Jerusalem",
      kind: "suburb",
      lat: 31.79,
      lon: 35.21,
    };
    const far = {
      ...withoutBox,
      id: "f",
      label: "Jerusalem, Ohio",
      kind: "village",
      lat: 40,
      lon: -82,
    };
    expect(collapseToSettlement([city, inside])).toEqual([city]);
    expect(collapseToSettlement([city, far])).toHaveLength(2);
    expect(collapseToSettlement([inside, city])).toHaveLength(2);
  });
});

describe("departure time", () => {
  it("parses depart and rejects past, far-future and malformed times", async () => {
    const { parseDeparture } = await import("@/lib/api");
    const now = Date.parse("2026-10-20T08:00:00Z");
    expect(parseDeparture(new URLSearchParams(), now)).toBeUndefined();
    expect(parseDeparture(new URLSearchParams({ depart: "now" }), now)).toBeUndefined();
    expect(
      parseDeparture(new URLSearchParams({ depart: "2026-10-20T17:00:00Z" }), now)?.toISOString(),
    ).toBe("2026-10-20T17:00:00.000Z");
    expect(() =>
      parseDeparture(new URLSearchParams({ depart: "2026-10-20T07:00:00Z" }), now),
    ).toThrow(/past/);
    expect(() =>
      parseDeparture(new URLSearchParams({ depart: "2026-10-30T08:00:00Z" }), now),
    ).toThrow(/7 days/);
    expect(() => parseDeparture(new URLSearchParams({ depart: "tomorrow" }), now)).toThrow(/ISO/);
  });

  it("keys caches by 15-minute departure slots and treats the next few minutes as now", async () => {
    const { departureKey, isFutureDeparture } = await import("@/services/TripService");
    const now = Date.parse("2026-10-20T08:00:00Z");
    expect(departureKey(undefined, now)).toBe("now");
    expect(departureKey(new Date(now + 2 * 60_000), now)).toBe("now");
    expect(isFutureDeparture(new Date(now + 60 * 60_000), now)).toBe(true);
    expect(departureKey(new Date(now + 60 * 60_000), now)).toBe(
      departureKey(new Date(now + 64 * 60_000), now),
    );
    expect(departureKey(new Date(now + 60 * 60_000), now)).not.toBe(
      departureKey(new Date(now + 90 * 60_000), now),
    );
  });

  it("asks TomTom for predicted traffic at the departure time", async () => {
    restore = withEnv({ TOMTOM_API_KEY: "k", TOMTOM_URL: "https://tt.example.org" });
    const departAt = new Date("2026-10-21T14:00:00Z");
    mockFetch((url) => {
      expect(url.searchParams.get("departAt")).toBe("2026-10-21T14:00:00+00:00");
      return jsonResponse({
        routes: [
          {
            summary: { lengthInMeters: 1000, travelTimeInSeconds: 100 },
            legs: [
              {
                points: [
                  { latitude: 31, longitude: 35 },
                  { latitude: 31.01, longitude: 35 },
                ],
              },
            ],
          },
        ],
      });
    });
    const route = await tomtomRouting
      .create(getConfig())
      .route(JERUSALEM, TEL_AVIV, "car", "en", { departAt });
    expect(route.trafficKind).toBe("predicted");
  });

  it("plans a later trip: forecast weather at departure + ETA, no live flow sampling, old incidents dropped", async () => {
    restore = withEnv({
      OSRM_URL: "https://osrm.example.org/routed-car",
      OPEN_METEO_URL: "https://meteo.example.org",
      TOMTOM_API_KEY: "k",
      TOMTOM_URL: "https://tt.example.org",
      ROUTING_PROVIDER: "osrm",
      PARKING_ENABLED: "false",
    });
    const departAt = new Date(Date.now() + 26 * 3_600_000);
    const flowCalls: string[] = [];
    let forecastDays = "";
    mockFetch((url) => {
      if (url.hostname === "osrm.example.org") {
        return jsonResponse({
          code: "Ok",
          routes: [
            {
              distance: 33_000,
              duration: 1800,
              geometry: { type: "LineString", coordinates: line.map(([lat, lon]) => [lon, lat]) },
              legs: [{ steps: [] }],
            },
          ],
        });
      }
      if (url.hostname === "meteo.example.org") {
        forecastDays = url.searchParams.get("forecast_days") ?? "";
        const n = url.searchParams.get("latitude")!.split(",").length;
        const hourStart = Math.floor(Date.now() / 3_600_000) * 3_600_000;
        const times = Array.from({ length: 72 }, (_, i) =>
          new Date(hourStart + i * 3_600_000).toISOString().slice(0, 16),
        );
        return jsonResponse(
          Array.from({ length: n }, () => ({
            current: { time: times[0], temperature_2m: 99 },
            hourly: { time: times, temperature_2m: times.map((_, i) => i) },
          })),
        );
      }
      if (url.pathname.includes("flowSegmentData")) {
        flowCalls.push(url.href);
        return jsonResponse({ flowSegmentData: { currentSpeed: 10, freeFlowSpeed: 50 } });
      }
      if (url.pathname.includes("incidentDetails")) {
        return jsonResponse({
          incidents: [
            {
              geometry: { type: "Point", coordinates: [35, 31.1] },
              properties: {
                id: "ends-soon",
                iconCategory: 9,
                endTime: new Date(Date.now() + 3_600_000).toISOString(),
              },
            },
            {
              geometry: { type: "Point", coordinates: [35, 31.2] },
              properties: {
                id: "long-works",
                iconCategory: 9,
                endTime: new Date(Date.now() + 5 * 86_400_000).toISOString(),
              },
            },
          ],
        });
      }
      throw new Error(`unexpected ${url.href}`);
    });
    const service = new TripService(new ParkingService());
    const report = await service.plan(
      { lat: 31, lon: 35 },
      { lat: 31.3, lon: 35 },
      "en",
      "car",
      departAt,
    );
    expect(report.departureIsNow).toBe(false);
    expect(report.departureTime).toBe(departAt.toISOString());
    expect(Number(forecastDays)).toBeGreaterThanOrEqual(3);
    expect(report.weatherAlong.status).toBe("ok");
    if (report.weatherAlong.status === "ok") {
      expect(report.weatherAlong.data.every((p) => p.kind === "forecast")).toBe(true);
      // The first point is at departure, ~26 h ahead: hourly slot 26 (value 26), not "current" (99).
      expect(report.weatherAlong.data[0]!.temperatureC).toBeGreaterThanOrEqual(25);
      expect(report.weatherAlong.data[0]!.temperatureC).toBeLessThanOrEqual(27);
    }
    expect(report.trafficAlong).toEqual({ status: "unavailable", reason: "not_live" });
    expect(flowCalls).toHaveLength(0);
    expect(report.incidents.status).toBe("ok");
    if (report.incidents.status === "ok")
      expect(report.incidents.data.map((i) => i.id)).toEqual(["tomtom:long-works"]);

    // Leaving now still samples live flow.
    const now = await service.plan({ lat: 31, lon: 35 }, { lat: 31.3, lon: 35 }, "en");
    expect(now.departureIsNow).toBe(true);
    expect(now.trafficAlong.status).toBe("ok");
    expect(flowCalls.length).toBeGreaterThan(0);
  });
});

describe("cameras along the route", () => {
  it("measures distance to segments, not just vertices", () => {
    const cumulative = cumulativeDistances(line);
    // Halfway between the 2nd and 3rd vertex (vertices are ~11 km apart), ~190 m east.
    const near = nearestOnLine(line, cumulative, { lat: 31.15, lon: 35.002 }, 300);
    expect(near).not.toBeNull();
    expect(near!.distanceM).toBeGreaterThan(150);
    expect(near!.distanceM).toBeLessThan(230);
    expect(near!.distanceAlongM).toBeGreaterThan(16_000);
    expect(near!.distanceAlongM).toBeLessThan(17_400);
    expect(nearestOnLine(line, cumulative, { lat: 31.15, lon: 35.01 }, 300)).toBeNull();
    expect(nearestOnLine([], [], { lat: 31, lon: 35 })).toBeNull();
  });

  it("spreads a long camera list evenly along the route", () => {
    const items = Array.from({ length: 100 }, (_, i) => i);
    const picked = spreadEvenly(items, 5);
    expect(picked).toEqual([0, 25, 50, 74, 99]);
    expect(spreadEvenly([1, 2], 5)).toEqual([1, 2]);
  });

  it("lists cameras near the route in the order they are passed, with an ETA", async () => {
    restore = withEnv({
      OSRM_URL: "https://osrm.example.org/routed-car",
      WEATHER_ENABLED: "false",
      PARKING_ENABLED: "false",
    });
    mockFetch((url) => {
      if (url.hostname === "osrm.example.org") {
        return jsonResponse({
          code: "Ok",
          routes: [
            {
              distance: 33_000,
              duration: 1800,
              geometry: { type: "LineString", coordinates: line.map(([lat, lon]) => [lon, lat]) },
              legs: [{ steps: [{ ref: "1", name: "Hwy", distance: 33_000, duration: 1800 }] }],
            },
          ],
        });
      }
      throw new Error(`unexpected ${url.href}`);
    });
    const camera = (id: string, lat: number, lon: number): Camera => ({
      id,
      name: id,
      country: "il",
      city: "test",
      lat,
      lon,
      cameraType: "traffic",
      mediaType: "image",
      sourceUrl: "https://example.org",
      mediaUrl: "https://example.org/a.jpg",
      operator: { name: "Op" },
      license: { name: "CC BY 4.0", termsUrl: "https://example.org/terms" },
      permissions: { embedAllowed: true, aiAnalysisAllowed: false, commercialUseAllowed: true },
      refreshSeconds: 60,
      verification: { lastVerified: "2026-10-21", verifiedBy: "test" },
      providerId: "community",
    });
    const listAll = vi.fn(async () => ({
      cameras: [
        camera("il-late", 31.25, 35.0005),
        camera("il-far", 31.05, 35.02),
        camera("il-early", 31.15, 35.002),
        // A second view from the same mast is not listed twice.
        camera("il-early-view-2", 31.15, 35.002),
      ],
      errors: [],
    }));
    const registry = { listAll } as unknown as CameraRegistry;
    const service = new TripService(new ParkingService(), registry);
    const report = await service.plan({ lat: 31, lon: 35 }, { lat: 31.3, lon: 35 }, "en");
    expect(listAll).toHaveBeenCalledOnce();
    expect(report.cameras.status).toBe("ok");
    if (report.cameras.status !== "ok") return;
    expect(report.cameras.data.map((c) => c.id)).toEqual(["il-early", "il-late"]);
    const [early] = report.cameras.data;
    expect(early!.display).toBe("embed");
    expect("mediaUrl" in early!).toBe(false);
    expect(early!.etaOffsetS).toBeGreaterThan(800);
    expect(early!.etaOffsetS).toBeLessThan(1000);
    // Cameras never count as "missing" trip data.
    expect(report.missing).not.toContain("cameras");
  });
});

describe("trip briefing", () => {
  const report = {
    from: { lat: 31, lon: 35 },
    to: { lat: 31.3, lon: 35 },
    route: { status: "unavailable", reason: "no_data" },
    weatherAlong: { status: "unavailable", reason: "error" },
    trafficAlong: { status: "unavailable", reason: "not_configured" },
    incidents: { status: "unavailable", reason: "not_configured" },
    destinationParking: { status: "unavailable", reason: "error" },
    missing: [],
  } as unknown as TripReport;

  /** Runs the briefing with the given stops lookup and returns the facts sent to the AI. */
  async function factsWith(stops: () => Promise<Section<TripStop[]>>) {
    restore = withEnv({ OLLAMA_URL: "http://ollama.local:11434" });
    let prompt = "";
    mockFetch(async (_url, init) => {
      prompt = JSON.parse(String(init?.body)).messages[1].content;
      return jsonResponse({ message: { content: "ok" } });
    });
    const summary = new SituationSummaryService(
      {} as never,
      {} as never,
      {} as never,
      undefined,
      { plan: async () => report, stops } as unknown as TripService,
      { reverse: async () => null } as never,
    );
    const pending = summary.summarizeTrip(report.from, report.to, "en");
    await vi.advanceTimersByTimeAsync(5_000);
    await pending;
    return prompt;
  }

  afterEach(() => vi.useRealTimers());

  it("tells the AI about places to stop", async () => {
    vi.useFakeTimers();
    const stop = { kind: "fuel", name: "Paz", distanceAlongM: 12_000, facilities: ["toilets"] };
    const prompt = await factsWith(async () => ({
      status: "ok",
      data: [stop as unknown as TripStop],
      freshness: "unknown",
      sources: [],
    }));
    expect(prompt).toContain('"name": "Paz"');
  });

  it("does not wait for a slow stops source", async () => {
    vi.useFakeTimers();
    const prompt = await factsWith(() => new Promise(() => undefined));
    expect(prompt).toMatch(/"placesToStop": \{\s+"missing": "error"/);
  });
});
