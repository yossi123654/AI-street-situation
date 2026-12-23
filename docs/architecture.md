# Architecture

A single Next.js app: a React front end, API routes, and services that combine
data from swappable providers. There is no database. Everything the server
remembers lives in memory and expires.

```
Browser (React, Leaflet, i18n)
   │  /api/*
   ▼
API routes (src/app/api)          rate limiting, input validation, uniform errors
   ▼
Services (src/services)           combine, cache and assess the data
   ▼
Providers (src/providers)         one small adapter per upstream service
```

## Where things live

| Path                | What                                                                |
| ------------------- | ------------------------------------------------------------------- |
| `src/app/api`       | HTTP endpoints. Thin: validate input, call a service                |
| `src/services`      | Business logic, caches, AI prompts                                  |
| `src/providers`     | Adapters for upstream services, and `registry.ts`, which picks them |
| `src/lib`           | Shared helpers: config, HTTP, geometry, freshness, rate limits      |
| `src/components`    | UI. `home/` is the start page, `trip/` is trip mode                 |
| `src/i18n/messages` | Every visible string, in Hebrew and English                         |
| `data/cameras`      | Community camera registry (JSON, validated in CI)                   |
| `data/osm`          | Prebuilt OpenStreetMap extract of parking and stops                 |
| `tests/unit`        | Unit tests with a mocked `fetch`                                    |
| `tests/e2e`         | Browser tests against `mock-upstream.mjs`, a fake of every upstream |

## Services

| Service                                           | Job                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| `AreaService`                                     | Home page: weather now and today, cameras within 50 km           |
| `LocationService`                                 | Address search and reverse lookup, cached for a day              |
| `SituationService`                                | Place report: weather, traffic, incidents and cameras            |
| `TripService`                                     | Route, then weather, traffic, incidents, stops and cameras on it |
| `ParkingService`, `PhotoService`                  | Parking and published photos near a point                        |
| `CameraRegistry`                                  | Merges camera sources and applies their permissions              |
| `CameraImageService`, `CameraAvailabilityService` | Fetch camera images safely, and check how old they are           |
| `VisionAnalyzer`, `SituationSummaryService`       | AI description of a camera image, and the written summaries      |

## Providers

A provider is used when its settings are present. For most kinds the first
enabled one wins; cameras, incidents and photos merge all of them.

| Kind      | Providers                                                     |
| --------- | ------------------------------------------------------------- |
| Geocoding | Nominatim, Photon, Google                                     |
| Weather   | Open-Meteo                                                    |
| Traffic   | TomTom, HERE                                                  |
| Incidents | TomTom, HERE, WZDx road-work feeds                            |
| Cameras   | Community registry, Fintraffic, LTA Singapore, TfL, Hong Kong |
| Parking   | OpenStreetMap: prebuilt extract, then Overpass                |
| Stops     | OpenStreetMap: prebuilt extract, then Overpass                |
| Routing   | OSRM, TomTom                                                  |
| Photos    | Panoramax, Wikimedia Commons                                  |
| AI        | Ollama, Anthropic                                             |

See [adding a provider](adding-a-provider.md).

## Principles

- **Parts fail alone.** If one source is down, its card says so and the rest of
  the report still shows.
- **No guessing.** Every value carries its source and time, and the freshness
  rules in `src/lib/freshness.ts` decide what may be called live.
- **The server fetches only what it knows.** Image URLs come from the registry
  or a provider, never from the browser. See [SECURITY.md](../SECURITY.md).
