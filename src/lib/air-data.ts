import "server-only";

import { unstable_cache } from "next/cache";

import { averageByDay, dailyAverages, pakistanToday, recentHours, type DayAverage, type HourValue } from "./air-history";
import { CITIES, cityBySlug } from "./cities";
import { db, hasDatabase } from "./db";
import { getAirHistory, usingSampleData } from "./openweather";

/** The collector clears this after each run, so pages show a new hour as soon as it's saved. */
export const AIR_HISTORY_TAG = "air-history";

export type AirHistory =
  | { kind: "ok"; byCity: Record<string, DayAverage[]>; sample: boolean }
  /** Not set up on this deployment. */
  | { kind: "no-database" }
  | { kind: "unavailable" };

/* ---- Sample data: stable made-up numbers for tests and local work without a database ---- */

const wave = (seed: number, i: number) => Math.sin(i / 3.1 + seed) * 0.35 + Math.sin(i / 1.7 + seed * 2) * 0.15;

function sampleDays(slug: string): DayAverage[] {
  const index = CITIES.findIndex((city) => city.slug === slug);
  const base = 25 + ((index * 37) % 120);
  const today = Date.parse(`${pakistanToday()}T00:00:00Z`);
  return Array.from({ length: 30 }, (_, i) => ({
    day: new Date(today - (29 - i) * 86_400_000).toISOString().slice(0, 10),
    pm25: Math.max(4, Math.round(base * (1 + wave(index, i)) * 10) / 10),
    // A short gap, as real data has: two days with too few readings.
    hours: i === 11 || i === 12 ? 3 : 24,
  }));
}

function sampleHours(slug: string): HourValue[] {
  const index = CITIES.findIndex((city) => city.slug === slug);
  const base = 25 + ((index * 37) % 120);
  const end = Math.floor(Date.now() / 3_600_000) * 3600;
  return Array.from({ length: 168 }, (_, i) => {
    const time = end - (167 - i) * 3600;
    const hourPk = (time / 3600 + 5) % 24;
    // Smog peaks at night and early morning, and clears in the afternoon.
    const daily = 1 + 0.45 * Math.cos(((hourPk - 4) / 24) * 2 * Math.PI);
    return { time, pm25: Math.max(3, Math.round(base * daily * (1 + wave(index, i / 24)) * 10) / 10) };
  });
}

/* ---- Real data ---- */

const cachedHistory = unstable_cache(
  async () => Object.fromEntries(await dailyAverages(db(), 30)),
  ["air-history-v1"],
  { revalidate: 3600, tags: [AIR_HISTORY_TAG] },
);

const cachedHours = unstable_cache(async (slug: string) => recentHours(db(), slug, 168), ["air-hours-v1"], {
  revalidate: 3600,
  tags: [AIR_HISTORY_TAG],
});

const isMissingTable = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "42P01";

/** Daily average PM2.5 for every city over the last 30 days. */
export async function loadAirHistory(): Promise<AirHistory> {
  if (!hasDatabase()) {
    if (!usingSampleData()) return { kind: "no-database" };
    return { kind: "ok", sample: true, byCity: Object.fromEntries(CITIES.map((city) => [city.slug, sampleDays(city.slug)])) };
  }
  try {
    return { kind: "ok", sample: false, byCity: await cachedHistory() };
  } catch (error) {
    // A new database before the collector's first run: nothing saved yet, which isn't an error.
    if (isMissingTable(error)) return { kind: "ok", sample: false, byCity: {} };
    console.error("Air history unavailable:", error instanceof Error ? error.message : error);
    return { kind: "unavailable" };
  }
}

/** One city's hourly PM2.5 over the last 7 days. */
export async function loadCityHours(slug: string): Promise<HourValue[]> {
  if (!hasDatabase()) return usingSampleData() ? sampleHours(slug) : [];
  try {
    return await cachedHours(slug);
  } catch {
    return [];
  }
}

/* ---- One city's history, from wherever it's available ---- */

export type CityAirHistory =
  | {
      kind: "ok";
      days: DayAverage[];
      hours: HourValue[];
      /** Saved hourly by Skycast, fetched from OpenWeather's history, or made up for local work. */
      source: "database" | "openweather" | "sample";
    }
  | { kind: "unavailable" };

/** The last 31 days of hourly air straight from OpenWeather, cached for an hour per city. */
const cachedOpenWeatherHistory = unstable_cache(
  async (slug: string) => {
    const city = cityBySlug(slug);
    if (!city) return { days: [], hours: [] };
    const end = Math.floor(Date.now() / 1000);
    const samples = (await getAirHistory(city, end - 31 * 86_400, end)).filter((s) => Number.isFinite(s.pm25) && s.pm25 >= 0);
    return {
      days: averageByDay(samples),
      hours: samples.slice(-168).map(({ time, pm25 }) => ({ time, pm25 })),
    };
  },
  ["air-openweather-history-v1"],
  { revalidate: 3600, tags: [AIR_HISTORY_TAG] },
);

/**
 * A city's last 30 days for its history page. Skycast's own hourly readings when the database
 * has them; otherwise the same numbers from OpenWeather's history API, so the page works before
 * the database is set up or while it's still filling.
 */
export async function loadCityAirHistory(slug: string): Promise<CityAirHistory> {
  if (hasDatabase()) {
    try {
      const days = (await cachedHistory())[slug] ?? [];
      if (days.length > 0) return { kind: "ok", days, hours: await loadCityHours(slug), source: "database" };
    } catch (error) {
      if (!isMissingTable(error)) console.error("Air history unavailable:", error instanceof Error ? error.message : error);
    }
  }
  if (usingSampleData()) return { kind: "ok", days: sampleDays(slug), hours: sampleHours(slug), source: "sample" };
  try {
    const { days, hours } = await cachedOpenWeatherHistory(slug);
    return days.length > 0 ? { kind: "ok", days, hours, source: "openweather" } : { kind: "unavailable" };
  } catch (error) {
    console.error("OpenWeather air history unavailable:", error instanceof Error ? error.message : error);
    return { kind: "unavailable" };
  }
}
