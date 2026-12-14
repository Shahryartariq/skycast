@AGENTS.md

# Skycast

Pakistan weather for 50 cities: live conditions, 5-day forecasts, air quality and ten years of climate data. Live: https://getskycast.vercel.app

## Stack

Next.js 16 (App Router), React 19, TypeScript, OpenWeather, Open-Meteo, Postgres, Vitest, Playwright.

Package manager: npm. Node.js: 22 (see `.nvmrc`).

## Commands

- `npm run dev`: start the dev server
- `npm run build`: production build
- `npm run lint`: lint
- `npm run typecheck`: type-check
- `npm test`: unit tests
- `npm run test:e2e`: browser tests (Playwright)

Other scripts are in `package.json`.

## Rules

- Never commit to `main`. Work on a branch and open a pull request.
- Before opening a pull request, run `npm run lint`, `npm run typecheck` and `npm test`. CI runs on every pull request.
- Write commit messages and pull request titles as one plain sentence that says what changed.
- Never commit secrets or `.env` files. A new environment variable also goes in `.env.example`, with no real value.
- Request middleware lives in `src/proxy.ts` (the Next.js 16 name for `middleware.ts`). Do not add a `middleware.ts`.
- `npm run climate`, `npm run map` and `npm run font` rebuild generated data files. Run them only when the source data changes.
- When behaviour or setup changes, update `README.md` in the same pull request.
