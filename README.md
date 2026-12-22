# Skycast: Pakistan weather

[![CI](https://github.com/Shahryartariq/skycast/actions/workflows/ci.yml/badge.svg)](https://github.com/Shahryartariq/skycast/actions/workflows/ci.yml)

**[Live site: getskycast.vercel.app](https://getskycast.vercel.app)**

A fast, free, ad-free weather site for Pakistan. It covers 50 cities, hill stations and valleys with live conditions, 5-day forecasts, air quality and ten years of climate data. The colour of the page follows the real sky: blue on a clear afternoon, warm at sunrise and sunset, dark at night, grey in the rain.

<p align="center">
  <img src="docs/screenshot.png" alt="Skycast home page: Pakistan weather today, with the hottest and coldest cities, the worst air quality, and a map of 50 cities coloured by temperature" width="72%">
  &nbsp;
  <img src="docs/screenshot-mobile.png" alt="Skycast on a phone in dark mode showing the Karachi forecast" width="22%">
</p>

| Lighthouse | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Mobile | 94–99 | 100 | 100 | 100 |
| Desktop | 100 | 100 | 100 | 100 |

Measured on the home, city, province and air quality pages of a local production build, with no layout shift on any of them.

## Why Pakistan

"Weather" on its own is a search term nobody new can win. The big global sites own it. So Skycast picks a niche and serves it better than a global site can:

- **Local knowledge.** A note on what makes each place's weather different: Lahore's smog, Karachi's sea breeze, why Gilgit is so dry, when the road to Naran closes.
- **Places global sites treat as an afterthought,** such as Skardu, Hunza, Ziarat, Mithi and the Neelum Valley.
- **Local search behaviour.** Search works in Urdu (`لاہور`), and with the names people really use: Pindi, DG Khan, Mingora, Lyallpur. "Hyderabad" means Sindh, not India.
- **The numbers people compare.** Air quality is shown as a US AQI figure during smog season, not a generic 1-to-5 scale.

## Features

- **National overview**: the hottest and coldest places, where it's raining, and the worst air right now, plus a map of all 50 cities coloured by temperature.
- **50 city pages** with the next 24 hours, a 5-day forecast, wind, humidity, sunrise and sunset, and AQI.
- **Climate tables** for every city: monthly highs, lows and rain, the most comfortable months and the wettest.
- **Six province pages** and a **live air quality ranking** of every city, with health guidance for each level.
- **The outlook at a glance**: every forecast says when rain is most likely ("Rain likely on Sunday, 82%") and flags unhealthy air.
- **Search anywhere in the world**, with keyboard-friendly suggestions. The big cities are offered before you type, and recent places are remembered on your device until you clear them.
- **Weather at my location, no typing**: [/my-location](https://getskycast.vercel.app/my-location) shows your IP address, your approximate place and its forecast, with no permission prompt. One tap switches to your exact location instead.
- **Compare two cities** side by side at `/compare/lahore-vs-islamabad`: today's weather, rain chance, air quality, the next five days and monthly averages, with a one-line summary of the difference. Each pair has one address (bigger city first), so the other order and the picker form redirect there.
- **Rain and cloud map** on every Pakistani weather page: current rain or cloud cover on a street map, with zoom. Drawn as an SVG of map tiles (no map library), loaded only when it scrolls into view. The street map is OpenStreetMap's own tiles. Weather tiles come through Skycast's own `/api/map` route, so the OpenWeather key stays on the server, and that route only serves tiles around Pakistan at the zooms the map uses.
- **Air quality history** for every city at `/air-quality/lahore`: daily average AQI for the last 30 days, hourly AQI for the last 7, the worst and cleanest days and how many were unhealthy. A scheduled job saves every city's reading once an hour into Postgres, and the ranking page shows each city's month as a sparkline.
- **A background that matches the weather**: light rain or snow falling behind the forecast, frost in the corners when it feels 5°C or colder, a warm glow at 35°C and up, and slow clouds on ordinary days. A city's forecast slides in when you open it. Everything stays still if your device asks for reduced motion.
- °C or °F, remembered for your next visit, and times in the place's own time zone.
- **Dark mode**: follows your device by default, or pick light or dark. The choice is remembered, with no flash on load, and open tabs stay in step.
- **Works without JavaScript**: pages render on the server, search falls back to a normal form, and the theme follows your device.
- **Installable** on a phone's home screen, with an offline page instead of the browser's error when the connection drops. Weather is never cached on the device, so an old forecast is never shown as current.

<p align="center">
  <img src="docs/screenshot-city.png" alt="The Lahore page, with current conditions and an hourly forecast" width="48%">
  &nbsp;
  <img src="docs/screenshot-air.png" alt="Pakistan air quality today, with cities ranked by estimated AQI" width="48%">
</p>

## Tech stack

| Area | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, Server Components, Route Handlers, Proxy) |
| Language | TypeScript (strict) |
| UI | React 19, hand-written CSS, SVG icons and charts drawn for this app, no UI or chart libraries |
| Font | Bricolage Grotesque, self-hosted through `next/font` |
| Live data | [OpenWeather](https://openweathermap.org/api) current weather, 5-day forecast, air pollution and geocoding APIs (free plan) |
| Climate data | ERA5 reanalysis through [Open-Meteo](https://open-meteo.com/), built into a static file by a script |
| Tests | Vitest (102 unit, API and Postgres tests), Playwright (181 end-to-end runs on desktop and mobile), axe-core accessibility checks in both themes |
| CI | GitHub Actions: dependency audit, lint, type check, unit tests, build, end-to-end tests; CodeQL code scanning; Dependabot |
| Database | Postgres on [Neon](https://neon.tech) (through Vercel), with [postgres.js](https://github.com/porsager/postgres); only for air quality history |
| Scheduled job | GitHub Actions, hourly, authenticated with a GitHub OIDC token checked by [jose](https://github.com/panva/jose) |
| Hosting | Vercel |

## How it works

```
Browser ──▶ Next.js on Vercel ──▶ OpenWeather (live, cached)
            ├─ /                     national overview; lookups with ?q= or ?lat=&lon=
            ├─ /weather/[city]       50 city pages
            ├─ /pakistan/[province]  6 province pages
            ├─ /air-quality          live ranking, with each city's month
            ├─ /air-quality/[city]   30-day history from Postgres
            ├─ /about                sources and limits
            ├─ /api/places           suggestions for the search box
            └─ /api/cron/air         saves every city's air, once an hour ──▶ Postgres

GitHub Actions (hourly) ──OIDC token──▶ /api/cron/air

scripts/build-climate.ts ──▶ Open-Meteo ──▶ src/lib/data/climate.json (committed)
```

- **The API key stays on the server.** The browser only talks to this app, so the key never appears in the HTML, the JavaScript bundle or network requests.
- **Each kind of data is cached for as long as it stays true**: current weather for 10 minutes, the forecast for 30 (it comes in 3-hour steps), air quality for an hour (it's an hourly model), place lookups for a week. With all 50 cities kept warm that's about 7.5 calls a minute, roughly a third of the free plan's monthly allowance.
- **The server runs in Mumbai** (`vercel.json`), the closest Vercel region to Pakistan. Vercel's default is Washington, which put a round trip from Singapore to the US East Coast in front of every page.
- **Pages share their requests.** A city's reading on the home page, its province page and its own page is one cached call. The home, province and air quality pages also keep all 50 readings as one cache entry for five minutes, so they make one cache read instead of 100. A set with more than a fifth of the cities missing is never kept.
- **Failure is contained.** A rate limit or dropped connection gets one retry. If a city still fails, it keeps its card and link but loses the number, so one bad reading never takes down a page. If a whole page fails, the error page has search and a "Try again" that fetches the page again from the server. It's marked `noindex`, so it can't replace a good page in search results.
- **Climate data is built once, not fetched at runtime.** A script reduces 10 years of daily data per city to 12 monthly rows. The app makes no calls for it and has no dependency on that service.
- **The raw API data becomes one typed `Snapshot`** in `src/lib/forecast.ts`. That code is pure functions with unit tests.

## Decisions worth a look

**Hiding data that's wrong.** ERA5 is a model on a coarse grid, and in deep valleys it blends in the surrounding peaks. It gave Gilgit about 1,400 mm of rain a year, while weather stations in Gilgit-Baltistan measure roughly 150 to 500 mm. I compared every city against what's known, then hid rainfall for the 10 places where it can't be trusted and said why on the page.

**A canonical URL bug you can't see.** Vercel's `VERCEL_PROJECT_PRODUCTION_URL` resolved to an auto-generated alias that returned 404, so every canonical link and the sitemap told Google the real pages lived at a dead address. Everything looked fine in a browser. The domain is now set explicitly, and tests pin it.

**A map without a map library.** A script turns Natural Earth's boundaries into two SVG paths and checks all 50 cities against them. Each city is then a dot at its real coordinates, coloured by temperature, so the page loads no mapping code or tiles. Jammu and Kashmir is drawn as disputed territory, following Pakistan's official map.

**A strict CSP has a cost.** Nonces need every page to render per request, because a prerendered page can't carry one. Two new pages were silently prerendered, which would have blocked all their scripts in production, so there's now a test that checks the nonce on every page type. Weather pages are dynamic anyway, and the data behind them is cached, so the trade is cheap here.

**Dark mode without a flash or an inline script.** The usual approach keeps the choice in `localStorage` and runs an inline script before first paint, which a strict CSP has to make room for. Pages here already render per request, so the server reads a cookie and sends the right theme in the HTML. The first frame is correct, and the CSP didn't change. "System" stores nothing and leaves it to CSS, so that path needs no JavaScript at all.

**Prefetching that cost more than it saved.** Next.js prefetches every link on screen. With over 100 links on a page and no static routes to warm, that meant 30 to 45 background requests per page view, each one a function call, and real clicks queued behind them. Flaky end-to-end tests exposed it: a measurement showed the cause, and turning prefetching off fixed both the tests and the waste.

**"My location" without a lookup service or a prompt.** Vercel's edge already looks up every visitor's IP and adds the city and coordinates as request headers (overwriting anything the browser sends), so `/my-location` reads them on the server and needs no third-party IP API, no API key and no browser permission. Only coordinates rounded to about 1 km reach OpenWeather. The page is per visitor, so it's sent with `Cache-Control: private, no-store`. IP locations can be tens of kilometres off, and some Pakistani mobile networks route through Islamabad or Karachi, so the page says so and offers the exact location one tap away.

**Cutting copy that only repeated the numbers.** Pages used to end with question-and-answer blocks ("What is the temperature in Lahore right now? It's 23°C…") written for search engines. Every answer repeated a figure already on the page, so they went. The one thing they added, when rain is coming, is now a single line under the temperature. Notes that said nothing ("Above average sea-level pressure") went too; a note only appears when it tells you something, like haze cutting visibility.

**°F that sticks, without a redirect.** Choosing °F sets a cookie, and the proxy quietly rewrites later requests to the °F view, so a clean address still shows your choice. The °C link clears the cookie in the browser and goes to the clean address. Without JavaScript it carries `?units=metric`, which the proxy turns into a redirect that clears the cookie. Pages are never stored in a shared cache, so a cookie-dependent page is safe.

## SEO

- Titles and descriptions built around what people search for, with live conditions and the Urdu phrase in each city's description.
- Real written content on every city page, to avoid thin, templated pages.
- A clear hierarchy: home → province → city, with visible breadcrumbs, and links to nearby cities based on real distance. Every city is one click from the home page.
- Structured data: `WebSite`, `WebApplication`, `SoftwareSourceCode`, `WebPage` with `City` and `GeoCoordinates`, `BreadcrumbList`, and an `ItemList` for the air quality ranking. The author is one `Person`, referenced by `@id`.
- Titles stay within about 60 characters and descriptions within about 160, so search results show them whole. The brand is left off when a long city name needs the room.
- `sitemap.xml` lists the 127 pages we want found, without dates: the only one we could give is the build's. Search lookups, the °F view and preview deployments stay out of the index.
- Open Graph and Twitter cards with a generated image for every city, province, city air history and comparison.
- Unknown addresses return a real `404`, and old URLs redirect.

**Weather effects in CSS, not a canvas.** The background effects are a few dozen empty elements animated with `transform` and `opacity` only, so they run on the compositor and never trigger layout. The per-particle values (position, speed, delay) come from `nth-child` rules in the stylesheet rather than inline styles, because the strict CSP blocks `style` attributes. Rain and snow go by the condition; otherwise the "feels like" temperature picks cold, hot or calm (`src/lib/effects.ts`). The arrival fade starts at 30% opacity, not zero, because fully transparent text doesn't count as painted and would delay Largest Contentful Paint.

**An hourly job with no shared secret.** The air history needs a reading every hour. Vercel's free plan runs cron jobs once a day, so a GitHub Actions workflow (`.github/workflows/air-history.yml`) calls `/api/cron/air` instead. Rather than a shared secret that could leak, the workflow asks GitHub for a signed OIDC token, and the route checks GitHub's signature, the audience, and that the token comes from this repository's collector workflow on `main` (`src/lib/cron-auth.ts`). A forged or borrowed token gets a 401 before anything else runs.

**Missed hours fill themselves in.** Scheduled workflows can run late or be skipped. Each run checks every city's newest saved hour: up to date means one current reading, and a gap (including the very first run) means one call to OpenWeather's history API from the last saved hour to now. So the first run fills a whole month, and a missed run heals on the next one, always with one request per city. Readings are upserted by city and hour, so running twice does no harm, and rows older than 120 days are deleted.

**History works before the database does.** A city's page uses Skycast's own saved readings when the database has them, and otherwise asks OpenWeather's history API for the same 30 days (cached for an hour per city). So the pages are complete on a fresh deployment, while the database is empty, or if it's never set up; the database adds the ranking's sparklines and a record that doesn't depend on OpenWeather keeping history. The collector workflow passes with a warning when no database is configured, so a red run always means something broke.

**Daily averages, not snapshots.** The official AQI uses a 24-hour average, so the history page averages each day's hourly PM2.5 in Pakistan time before converting it. Days with fewer than six hours of readings are shown as gaps, not guesses. Pages read the database through a one-hour cache that the collector clears after each run.

## Security and accessibility

- A strict Content Security Policy with a fresh nonce on every request (`src/proxy.ts`, `src/lib/csp.ts`), plus `X-Frame-Options`, `Referrer-Policy`, HSTS and a `Permissions-Policy` that allows only geolocation.
- Google Analytics is opt-in through `GA_MEASUREMENT_ID` and loads under the same nonce-based policy. Locations from "Use my exact location" are rounded to about 1 km before they go into the URL. The IP address on `/my-location` is shown only to its owner and never stored, logged by the app or sent to analytics.
- Input to `/api/places` is validated, and errors never echo the upstream URL (which holds the key).
- Searches and coordinates that reach OpenWeather are rate-limited per IP address (30 a minute for pages, 60 for suggestions), with a plain "Too many searches" page. Weather calls round coordinates to about 1 km, so a script sending endless slightly different coordinates mostly hits the cache.
- CI fails on high-severity advisories in production dependencies, actions are pinned to exact commits, and CodeQL scans every pull request. See [SECURITY.md](SECURITY.md) to report a problem.
- Landmarks, a skip link, a fully keyboard-operable search combobox, visible focus, text contrast of at least 4.5:1 on every sky colour, and support for reduced motion. End-to-end tests run axe-core on every page type and fail on any serious WCAG 2.1 AA issue.

## Known limits

- Skycast isn't a warning service. For floods and heat waves, follow the [Pakistan Meteorological Department](https://www.pmd.gov.pk/) and [NDMA](https://www.ndma.gov.pk/).
- AQI figures are estimates from a global model, not local monitors, so they can differ from sites that use sensors.
- Mountain forecasts and climate averages are less accurate than those for the plains. Averages can run several degrees cool in deep valleys.
- The free OpenWeather plan allows 60 calls a minute, and a fully cold cache needs more than that. Readings that miss out fill in on later requests. Lookups are rate-limited per server instance, which stops bursts from one client; a busier site should also add a rate-limit rule in the Vercel Firewall, which counts across all instances.
- `/my-location` relies on Vercel's IP headers. Run anywhere else (including `npm run dev`), it shows "We couldn't tell where you are" and offers the exact location instead.
- The interface is in English, with Urdu names and search. Full Urdu pages are the natural next step.
- GitHub pauses scheduled workflows in a repository with no activity for 60 days. If that happens the history stops growing until the workflow is re-enabled, and the next run fills the gap (up to the 120 days kept).

## Run it locally

You need Node.js 20.9 or newer; CI and the scripts use the version in `.nvmrc` (22).

```bash
npm install
cp .env.example .env.local      # then paste your key into .env.local
npm run dev                     # http://localhost:3000
```

Get a free API key at [openweathermap.org](https://home.openweathermap.org/api_keys). New keys can take up to two hours to start working.

No key yet? Run with the built-in sample data instead:

```bash
WEATHER_SAMPLE_DATA=1 npm run dev
```

### Environment variables

| Name | Required | What it does |
|---|---|---|
| `OPENWEATHER_API_KEY` | Yes | Your OpenWeather key. Server-side only. |
| `SITE_URL` | No | Public address for canonical links and the sitemap. Defaults to `https://getskycast.vercel.app` on Vercel and `http://localhost:3000` elsewhere. |
| `GOOGLE_SITE_VERIFICATION` | No | The code from Google Search Console's HTML tag method. |
| `GA_MEASUREMENT_ID` | No | Google Analytics 4 measurement ID (`G-…`). When set, the Google tag loads with the page's CSP nonce and the policy allows Google's analytics hosts; when unset, nothing from Google loads. |
| `WEATHER_SAMPLE_DATA` | No | Set to `1` to use the sample data in `src/lib/fixtures`. Ignored in Vercel production. |
| `DATABASE_URL` | No | Postgres for air quality history. Vercel's Neon integration sets it (or `POSTGRES_URL`). Without it the site works as before and history pages say so. |
| `CRON_SECRET` | No | Lets Vercel Cron (or you) run the collector with `Authorization: Bearer <secret>`. At least 32 characters. Not needed for the GitHub workflow. |
| `SKYCAST_LOOKUPS_PER_MINUTE` | No | Searches and coordinate lookups allowed per IP per minute (default 30; suggestions get twice that). |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Build and run the production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run the TypeScript compiler |
| `npm test` | Unit and API route tests (Vitest) |
| `npm run test:e2e` | End-to-end and accessibility tests with Playwright, against the production build and sample data |
| `npm run climate` | Rebuild the climate data from Open-Meteo. Needs Node.js 22.18 or newer; run it about once a year. |
| `npm run map` | Rebuild the map outline from Natural Earth. Needs Node.js 22.18 or newer. |
| `npm run font` | Rebuild the brand font, cut to the weights and characters the site uses. Needs `pip install fonttools brotli`. |

Before running `npm run test:e2e` the first time, install the browser with `npx playwright install chromium`.

## Project structure

```
src/
  app/
    page.tsx                 National overview, and lookups for anywhere else
    weather/[city]/          City pages and their social images
    pakistan/[province]/     Province pages and their social images
    air-quality/, about/     Air quality ranking; sources and limits
    api/places/route.ts      City search for the search box
    sitemap.ts, robots.ts, manifest.ts, opengraph-image.tsx, apple-icon.tsx, pwa-icon/
    layout.tsx, error.tsx, global-error.tsx, not-found.tsx, globals.css
  components/                Page shell, national view, map, forecasts, climate, search, theme, icons
  lib/
    cities.ts                The 50 places: coordinates, Urdu names, aliases, search
    guides.ts                Hand-written notes on each place
    climate.ts, data/        Monthly climate data and summaries
    outlook.ts               The rain and air-quality line under each forecast
    seo.ts                   Page metadata and structured data
    csp.ts, analytics.ts     Security policy; optional Google Analytics
    rate-limit.ts            Per-IP limits on lookups that reach OpenWeather
    theme.ts, units.ts       Cookies that remember the theme and °F
    openweather.ts           Server-only API client (key, caching, retries, sample data)
    load.ts                  Loading and error handling shared by the pages
    forecast.ts              Raw API data → Snapshot
    conditions.ts            Weather codes, labels and sky colours
    format.ts, time.ts       Units, US AQI, conversions and time zones
    query.ts, site.ts        URLs and the canonical address
  fonts/                     The brand font, subset (OFL)
  proxy.ts                   Content Security Policy with nonces; 404s, redirects, rate limits and the °F cookie
public/                      Offline page and its service worker
scripts/                     Builds climate data and the map outline; checks coordinates against a geocoder
e2e/                         Playwright tests
```

## History

This project started in 2021 as a small Create React App exercise. In 2026 it was rebuilt from scratch with Next.js and TypeScript, then refocused from "weather for any city" to Pakistan.

## Credits

Live weather from [OpenWeather](https://openweathermap.org/). Climate data from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on ERA5 from the Copernicus Climate Change Service. Map outline from [Natural Earth](https://www.naturalearthdata.com/) (public domain). Built by [Muhammad Shehryar](https://github.com/Shahryartariq).

## License

[MIT](LICENSE)
