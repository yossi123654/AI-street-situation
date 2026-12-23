<h1 align="center">AI Street Situation · תמונת מצב</h1>

<p align="center">
  <b>What's happening right now on any street?</b><br>
  Type an address and see the weather, traffic, parking, public cameras and street photos,<br>
  with a short AI summary. Open source, self-hosted, no API key needed to start.
</p>

<p align="center">
  <a href="https://github.com/yossi123654/AI-street-situation/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/yossi123654/AI-street-situation/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-0f766e"></a>
  <a href="CONTRIBUTING.md"><img alt="Contributions welcome" src="https://img.shields.io/badge/contributions-welcome-0f766e"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/yossipardo"><img alt="Buy me a beer" src="docs/images/buy-me-a-beer.svg" height="44"></a>
</p>

<p align="center">
  <a href="README.he.md">עברית</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/deploy.md">Deploy</a> ·
  <a href="docs/sources.md">Data sources</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

![Home page: weather, cameras and photos around you](docs/screenshots/home-en.webp)

## What it does

|                                                                                                                                                                                                        |                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plan a trip.** The route, arrival time, weather for when you reach each point, places to stop and parking at the end. Leave now or up to a week ahead.<br><br>![Trip](docs/screenshots/trip-en.webp) | **Find parking.** Car parks on the map with price, size and opening hours, and one-tap navigation in Waze or Google Maps.<br><br>![Parking](docs/screenshots/parking-en.webp) |
| **See the road ahead.** Live public cameras along your route, in the order you pass them.<br><br>![Cameras along the route](docs/screenshots/route-cameras.webp)                                       | **See the place.** Street-level photos of where you are going, with date, author and licence.<br><br>![Photos](docs/screenshots/photos.webp)                                  |

**Get the short version.** An AI summary says what matters, where each fact
came from and what is missing. It runs on a local model (Ollama) or the
Anthropic API. _Sample data in this picture; everything above is real._

![AI summary](docs/screenshots/ai-summary-en.webp)

And also:

- **Hebrew and English**, right-to-left included. Understands addresses the way
  Israelis type them: `רח' הרצל 10 ת"א`.
- **Honest data.** Every item shows its source and age. Missing data is
  listed, never guessed.
- **Private.** No accounts, analytics or tracking. Your location is rounded to
  about 1 km, and used only if you allow it.
- **Respects camera owners.** Images appear only where the terms allow it, and
  the AI never identifies people or licence plates.

## Quick start

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
git clone https://github.com/yossi123654/AI-street-situation.git
cd AI-street-situation
npm install
npm run dev
```

Open <http://localhost:3000>. That's it.

Prefer Docker? `docker compose up --build`.

### Turn on more

Copy `.env.example` to `.env.local` and set what you want. Everything is optional.

| Feature                  | Setting                                                              |
| ------------------------ | -------------------------------------------------------------------- |
| Live traffic + incidents | `TOMTOM_API_KEY` or `HERE_API_KEY`                                   |
| AI, local and free       | `OLLAMA_URL=http://localhost:11434`, then `ollama pull qwen2.5vl:7b` |
| AI, hosted               | `ANTHROPIC_API_KEY`                                                  |
| London traffic cameras   | `TFL_APP_KEY` (free)                                                 |
| Google address search    | `GEOCODING_PROVIDER=google` and `GOOGLE_MAPS_API_KEY`                |

### Put it online

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yossi123654/AI-street-situation)

The free services behind the app (Nominatim, Open-Meteo, OSRM and others) have
usage rules that you must follow. Read [the deployment guide](docs/deploy.md)
before sharing a public link.

## Documentation

- [Data sources](docs/sources.md): every source, its terms and its limits
- [Architecture](docs/architecture.md): how the code is organised
- [Deployment](docs/deploy.md): Render, Fly.io or your own server
- [Add a camera](docs/adding-a-camera.md) · [Add a data provider](docs/adding-a-provider.md)
- [Ask a camera operator for permission](docs/camera-permission-request.md): a ready letter in Hebrew and English

## Contributing

The most useful help right now: **public cameras in Israel** with clear terms,
new **data providers**, and **translations**. Start with
[CONTRIBUTING.md](CONTRIBUTING.md), and report security issues as described in
[SECURITY.md](SECURITY.md).

If the project is useful to you, you can [buy me a beer](https://buymeacoffee.com/yossipardo) 🍺

## Licence

[MIT](LICENSE). Third-party data keeps its own licence and attribution, as shown
in the app. The OpenStreetMap extracts in `data/osm` are © OpenStreetMap
contributors, [ODbL](data/osm/README.md).
