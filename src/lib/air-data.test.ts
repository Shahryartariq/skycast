import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Where a city's history comes from: the database when it has readings, OpenWeather otherwise. */
const state = vi.hoisted(() => ({
  hasDatabase: false,
  sample: false,
  stored: {} as Record<string, { day: string; pm25: number; hours: number }[]>,
  dbError: null as unknown,
  history: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: (...args: unknown[]) => unknown) => fn }));
vi.mock("./db", () => ({ hasDatabase: () => state.hasDatabase, db: () => ({}) }));
vi.mock("./air-history", async (original) => ({
  ...(await original<typeof import("./air-history")>()),
  dailyAverages: async () => {
    if (state.dbError) throw state.dbError;
    return new Map(Object.entries(state.stored));
  },
  recentHours: async () => [{ time: 1, pm25: 5 }],
}));
vi.mock("./openweather", () => ({ usingSampleData: () => state.sample, getAirHistory: state.history }));

const { loadCityAirHistory } = await import("./air-data");

const hourly = (n: number) => {
  const end = Math.floor(Date.now() / 3_600_000) * 3600;
  return Array.from({ length: n }, (_, i) => ({ time: end - (n - 1 - i) * 3600, pm25: 40, pm10: 60 }));
};

describe("loadCityAirHistory", () => {
  beforeEach(() => {
    Object.assign(state, { hasDatabase: false, sample: false, stored: {}, dbError: null });
    state.history.mockReset().mockResolvedValue(hourly(31 * 24));
  });
  afterEach(() => vi.restoreAllMocks());

  it("uses OpenWeather's history when there's no database, so the page works before setup", async () => {
    const history = await loadCityAirHistory("lahore");
    expect(history).toMatchObject({ kind: "ok", source: "openweather" });
    if (history.kind !== "ok") return;
    expect(history.days.length).toBeGreaterThanOrEqual(31);
    expect(history.hours).toHaveLength(168);
    expect(state.history).toHaveBeenCalledTimes(1);
  });

  it("prefers Skycast's own readings when the database has them", async () => {
    state.hasDatabase = true;
    state.stored = { lahore: [{ day: "2026-12-01", pm25: 80, hours: 24 }] };
    expect(await loadCityAirHistory("lahore")).toMatchObject({ kind: "ok", source: "database" });
    expect(state.history).not.toHaveBeenCalled();
  });

  it("falls back to OpenWeather while the database is empty or not created yet", async () => {
    state.hasDatabase = true;
    expect(await loadCityAirHistory("lahore")).toMatchObject({ source: "openweather" });
    state.dbError = Object.assign(new Error('relation "air_readings" does not exist'), { code: "42P01" });
    expect(await loadCityAirHistory("karachi")).toMatchObject({ source: "openweather" });
  });

  it("says it's unavailable when OpenWeather fails, instead of breaking the page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.history.mockRejectedValue(new Error("OpenWeather is down"));
    expect(await loadCityAirHistory("lahore")).toEqual({ kind: "unavailable" });
    state.history.mockResolvedValue([]);
    expect(await loadCityAirHistory("lahore")).toEqual({ kind: "unavailable" });
  });

  it("uses made-up numbers with sample data and no database", async () => {
    state.sample = true;
    expect(await loadCityAirHistory("lahore")).toMatchObject({ kind: "ok", source: "sample" });
    expect(state.history).not.toHaveBeenCalled();
  });
});
