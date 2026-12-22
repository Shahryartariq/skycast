import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const problems: string[] = [];

/** A transparent 1×1 PNG, standing in for the street map's tiles so tests don't need OpenStreetMap. */
const EMPTY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: EMPTY_PNG }),
  );
  problems.length = 0;
  page.on("pageerror", (error) => problems.push(error.message));
  // Script errors and Content Security Policy violations are logged as console errors.
  page.on("console", (message) => {
    // A deliberate 404 page logs its own status; that's expected, not a bug.
    if (message.type() === "error" && !message.text().includes("status of 404")) problems.push(message.text());
  });
});

test.afterEach(() => {
  expect(problems, "errors in the browser console").toEqual([]);
});

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** What Vercel's edge adds to a request from Islamabad (here in place of the real network). */
const VERCEL_ISLAMABAD = {
  "x-real-ip": "203.0.113.42",
  "x-vercel-ip-city": "Islamabad",
  "x-vercel-ip-country": "PK",
  "x-vercel-ip-timezone": "Asia/Karachi",
  "x-vercel-ip-latitude": "33.6938",
  "x-vercel-ip-longitude": "73.0652",
};

test.describe("weather at my location", () => {
  test("shows the IP address, the place and its weather without typing", async ({ page }) => {
    await page.setExtraHTTPHeaders(VERCEL_ISLAMABAD);
    const response = await page.goto("/my-location");
    // Built from this visitor's IP address: a shared cache must never keep it.
    expect(response!.headers()["cache-control"]).toMatch(/no-store/);
    expect(response!.headers()["cache-control"]).toMatch(/private/);

    const card = page.getByRole("region", { name: "Your location" });
    await expect(card.getByText("203.0.113.42")).toBeVisible();
    await expect(card.getByText("Islamabad, Pakistan")).toBeVisible();
    await expect(card.getByText("33.69° N, 73.07° E")).toBeVisible();
    await expect(card.getByText("Asia/Karachi")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Islamabad weather" })).toBeVisible();
    await expect(page.locator(".hero-temp")).toBeVisible();
    await expect(page.locator(".daily li")).toHaveCount(5);

    await card.getByRole("link", { name: "Full Islamabad page" }).click();
    await expect(page).toHaveURL(/\/weather\/islamabad$/);
  });

  test("keeps °F when switching units", async ({ page }) => {
    await page.setExtraHTTPHeaders(VERCEL_ISLAMABAD);
    await page.goto("/my-location");
    await page.getByRole("link", { name: "°F" }).click();
    await expect(page).toHaveURL(/\/my-location\?units=imperial$/);
    await expect(page.getByRole("heading", { level: 1, name: "Islamabad weather" })).toBeVisible();
  });

  test("finds the weather from the city alone", async ({ page }) => {
    await page.setExtraHTTPHeaders({ "x-vercel-ip-city": "Lahore", "x-vercel-ip-country": "PK" });
    await page.goto("/my-location");
    await expect(page.getByRole("heading", { level: 1, name: "Lahore weather" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Your location" }).getByText("Lahore, Pakistan")).toBeVisible();
  });

  test("copies the IP address", async ({ page, context, browserName, isMobile }) => {
    test.skip(browserName !== "chromium" || isMobile, "Clipboard permissions are a desktop Chromium feature");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setExtraHTTPHeaders(VERCEL_ISLAMABAD);
    await page.goto("/my-location");
    await page.getByRole("button", { name: "Copy IP address" }).click();
    await expect(page.getByRole("button", { name: "Copy IP address" })).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("203.0.113.42");
  });

  test("explains when the connection gives no location", async ({ page }) => {
    await page.goto("/my-location");
    await expect(page.getByRole("heading", { level: 1, name: "We couldn't tell where you are" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Use my exact location" })).toBeVisible();
  });

  test("is one click from every page", async ({ page }) => {
    await page.setExtraHTTPHeaders(VERCEL_ISLAMABAD);
    await page.goto("/");
    await page.getByRole("link", { name: "Check weather at my location" }).click();
    await expect(page).toHaveURL(/\/my-location$/);
    await page.goto("/weather/lahore");
    await page.getByRole("banner").getByRole("link", { name: "Weather at my location" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Islamabad weather" })).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`no serious WCAG 2.1 AA issues in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setExtraHTTPHeaders(VERCEL_ISLAMABAD);
      await page.goto("/my-location");
      await expectAccessible(page);
      await page.setExtraHTTPHeaders({});
      await page.goto("/my-location");
      await expectAccessible(page);
    });
  }
});

test.describe("flows", () => {
  test("coordinates near a listed city open its full page", async ({ page }) => {
    await page.goto("/?lat=31.55&lon=74.34");
    await expect(page).toHaveURL(/\/weather\/lahore$/);
    await expect(page.getByRole("heading", { level: 1, name: "Lahore weather" })).toBeVisible();
  });

  test("finds a city typed with the country, without a comma", async ({ page }) => {
    await page.goto("/?q=" + encodeURIComponent("karachi pakistan"));
    await expect(page).toHaveURL(/\/weather\/karachi$/);
  });

  test("recent places can be cleared", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("combobox", { name: "Search for a city" });
    await box.fill("paris");
    await page.getByRole("option", { name: /Paris/ }).click();
    await expect(page).toHaveURL(/lat=/);

    await box.focus();
    await expect(page.getByRole("listbox", { name: "Recent places" })).toContainText("Paris");
    await page.getByRole("button", { name: "Clear recent places" }).click();
    await expect(page.getByRole("listbox", { name: "Popular places" })).toBeVisible();
    await page.reload();
    await box.focus();
    await expect(page.getByRole("listbox", { name: "Popular places" })).toBeVisible();
  });

  test("shows an offline page instead of the browser's error", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Service workers are tested in Chromium");
    await page.goto("/");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // The worker takes control after it activates; reload so this page is controlled.
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    await page.goto("/weather/multan").catch(() => {});
    await expect(page.getByRole("heading", { level: 1, name: "You're offline" })).toBeVisible();
    await context.setOffline(false);
    await page.getByRole("link", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Multan weather" })).toBeVisible();
  });

  test("old social card addresses redirect to the new ones", async ({ request }) => {
    const response = await request.get("/weather/lahore/opengraph-image", { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe("/weather/lahore/opengraph-image/card");
    expect((await request.get("/weather/lahore/opengraph-image/card")).headers()["content-type"]).toBe("image/png");
  });

  test("social cards name the place in their alt text", async ({ page }) => {
    await page.goto("/pakistan/sindh");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", "Sindh weather forecast on Skycast");
  });
});

test.describe("weather", () => {
  test("the home page shows the whole country", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Pakistan weather today" })).toBeVisible();
    await expect(page.getByText("Hottest now")).toBeVisible();
    await expect(page.getByText("Coldest now")).toBeVisible();
    await expect(page.getByText("Worst air now")).toBeVisible();
    await expect(page.getByRole("img", { name: /temperature right now in 50 cities/ })).toBeVisible();
    await expect(page.locator(".pk-outline")).toHaveCount(1);
    await expect(page.locator(".pk-disputed")).toHaveCount(1);
    await expect(page.locator(".pk-region")).toContainText("Jammu & Kashmir");
    await expect(page.locator(".pk-dot")).toHaveCount(50);
    // Every city is one click from the home page, so crawlers can reach them all.
    await expect(page.locator(".province-card li a")).toHaveCount(50);
  });

  test("a city page has the forecast, its climate and its neighbours", async ({ page }) => {
    await page.goto("/weather/islamabad");
    await expect(page.getByRole("heading", { level: 1, name: "Islamabad weather" })).toBeVisible();
    await expect(page.getByText("اسلام آباد کا موسم")).toBeVisible();
    await expect(page.locator(".hero-temp")).toHaveText("24°");
    await expect(page.locator(".hourly li")).toHaveCount(8);
    await expect(page.locator(".daily li")).toHaveCount(5);
    await expect(page.locator(".detail-value").getByText(/^AQI \d+/)).toBeVisible();
    await expect(page.locator(".page")).toHaveAttribute("data-sky", "clear");
    await expect(page.getByRole("heading", { name: "Islamabad climate" })).toBeVisible();
    await expect(page.locator(".climate-table tbody tr")).toHaveCount(12);
    await expect(page.locator('.climate-table tr[aria-current="true"]')).toHaveCount(1);
    await expect(page.locator(".hero-outlook li").first()).toHaveText(/rain/i);
    await expect(page.locator(".city-grid a").first()).toHaveAttribute("href", "/weather/rawalpindi");
  });

  test("rainfall stays hidden where the climate model overstates it", async ({ page }) => {
    await page.goto("/weather/gilgit");
    await expect(page.locator(".climate-table tbody tr")).toHaveCount(12);
    await expect(page.getByRole("columnheader", { name: "Rain" })).toHaveCount(0);
    await expect(page.getByText(/Rainfall isn't shown/)).toBeVisible();
  });

  test("province pages list their cities", async ({ page }) => {
    await page.goto("/pakistan/sindh");
    await expect(page.getByRole("heading", { level: 1, name: "Sindh weather today" })).toBeVisible();
    await expect(page.locator(".city-grid a")).toHaveCount(8);
    await page.locator(".city-grid").getByRole("link", { name: /Karachi/ }).click();
    await expect(page).toHaveURL(/\/weather\/karachi$/);
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Sindh" })).toBeVisible();
  });

  test("the air quality page ranks every city, worst first", async ({ page }) => {
    await page.goto("/air-quality");
    await expect(page.getByRole("heading", { level: 1, name: "Pakistan air quality today" })).toBeVisible();
    await expect(page.locator(".aqi-table tbody tr")).toHaveCount(50);
    const readings = (await page.locator(".aqi-value").allTextContents()).map(Number);
    expect(readings).toEqual([...readings].sort((a, b) => b - a));
    await expect(page.getByRole("heading", { name: "Smog season in Pakistan" })).toBeVisible();
  });

  test("the about page explains the sources", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1, name: "About Skycast" })).toBeVisible();
    await expect(page.getByText(/ERA5 reanalysis/)).toBeVisible();
  });

  test("city pages switch to Fahrenheit and keep the city", async ({ page }) => {
    await page.goto("/weather/lahore");
    await expect(page.getByRole("heading", { level: 1, name: "Lahore" })).toBeVisible();
    const celsius = Number((await page.locator(".hero-temp").textContent())!.replace("°", "").replace("−", "-"));
    await page.getByRole("link", { name: "°F" }).click();
    await expect(page).toHaveURL(/\/weather\/lahore\?units=imperial$/);
    const fahrenheit = Number((await page.locator(".hero-temp").textContent())!.replace("°", "").replace("−", "-"));
    // Both readings are rounded from the same value, so they agree to within a degree.
    expect(Math.abs(fahrenheit - (celsius * 9) / 5 - 32)).toBeLessThanOrEqual(1);
    await expect(page.getByText(/mph/).first()).toBeVisible();
    // Links to other cities keep °F.
    await expect(page.locator(".city-grid a").first()).toHaveAttribute("href", /units=imperial/);
  });

  test("remembers °F on the next visit, and °C clears it", async ({ page, context }) => {
    await page.goto("/weather/lahore?units=imperial");
    expect((await context.cookies()).find((c) => c.name === "units")?.value).toBe("imperial");

    // A clean address later still shows °F.
    await page.goto("/weather/karachi");
    await expect(page.getByRole("link", { name: "°F" })).toHaveAttribute("aria-current", "true");
    await expect(page.getByText(/mph/).first()).toBeVisible();

    await page.getByRole("link", { name: "°C" }).click();
    await expect(page).toHaveURL(/\/weather\/karachi$/);
    await expect(page.getByRole("link", { name: "°C" })).toHaveAttribute("aria-current", "true");
    expect((await context.cookies()).find((c) => c.name === "units")).toBeUndefined();
  });

  test("shows the outlook: when rain is coming, and bad air", async ({ page }) => {
    await page.goto("/weather/lahore");
    const outlook = page.getByRole("list", { name: "Outlook" });
    await expect(outlook.getByRole("listitem").first()).toHaveText(/^(Rain likely|Chance of rain|Slight chance of rain|No rain expected)/);
  });

  test("the background matches the weather, and stays still for reduced motion", async ({ page }) => {
    // In the sample data Skardu is raining and Lahore is mild.
    await page.goto("/weather/skardu");
    await expect(page.locator(".fx")).toHaveAttribute("data-effect", "rain");
    await expect(page.locator(".fx")).toHaveAttribute("aria-hidden", "true");
    // The cards overlap the bottom of the sky; the sky must never paint over them.
    const heading = page.getByRole("heading", { name: "5-day forecast" });
    await heading.scrollIntoViewIfNeeded();
    const box = (await heading.boundingBox())!;
    const onTop = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest(".almanac") !== null,
      [box.x + 4, box.y + box.height / 2],
    );
    expect(onTop, "the forecast cards are drawn above the sky").toBe(true);
    await page.goto("/weather/lahore");
    await expect(page.locator(".fx")).toHaveAttribute("data-effect", "calm");
    await page.goto("/");
    await expect(page.locator(".fx")).toHaveCount(0);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/weather/skardu");
    await expect(page.locator(".fx i").first()).toBeHidden();
  });

  test("marks the current region in the header", async ({ page }) => {
    await page.goto("/weather/karachi");
    const regions = page.getByRole("navigation", { name: "Regions of Pakistan" });
    await expect(regions.getByRole("link", { name: "Sindh" })).toHaveAttribute("aria-current", "page");
    await expect(regions.getByRole("link", { name: "Punjab" })).not.toHaveAttribute("aria-current", "page");
    await page.goto("/air-quality");
    await expect(regions.getByRole("link", { name: "Air quality" })).toHaveAttribute("aria-current", "page");
  });

  test("the 404 page has search and city links", async ({ page }) => {
    await page.goto("/weather/atlantis");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Search for a city" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "Lahore" }).click();
    await expect(page).toHaveURL(/\/weather\/lahore$/);
  });

  test("searches with suggestions and the keyboard", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("combobox", { name: "Search for a city" });
    const options = page.getByRole("option");

    // Before any search, the big cities are offered.
    await box.focus();
    await expect(page.getByText("Popular")).toBeVisible();
    await expect(options.first()).toContainText("Karachi");

    // Cities we cover have their own page, and Hyderabad means the one in Sindh.
    await box.fill("Hyd");
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText("Sindh");
    await box.press("Enter");
    await expect(page).toHaveURL(/\/weather\/hyderabad$/);

    // Anywhere else in the world still works, by coordinates.
    await box.fill("Lon");
    await expect(options).toHaveCount(2);
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await box.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await box.press("Enter");
    await expect(page).toHaveURL(/lat=42.983/);
    await expect(page.getByText("Ontario, CA")).toBeVisible();

    // Places are remembered and offered next time.
    await box.focus();
    await expect(page.getByText("Recent")).toBeVisible();
    await expect(page.getByRole("option", { name: /London/ })).toHaveCount(1);
    await expect(page.getByRole("option", { name: /Hyderabad/ })).toHaveCount(1);
  });

  test("searches in Urdu", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("combobox", { name: "Search for a city" });
    await box.fill("لاہور");
    await expect(page.getByRole("option")).toHaveCount(1);
    await box.press("Enter");
    await expect(page).toHaveURL(/\/weather\/lahore$/);
  });

  test("works without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await page.getByRole("combobox", { name: "Search for a city" }).fill("Lahore");
    await page.getByRole("combobox", { name: "Search for a city" }).press("Enter");
    await expect(page).toHaveURL(/\/weather\/lahore$/);
    await expect(page.getByRole("heading", { level: 1, name: "Lahore" })).toBeVisible();

    await page.goto("/");
    await page.getByRole("combobox", { name: "Search for a city" }).fill("Tokyo");
    await page.getByRole("combobox", { name: "Search for a city" }).press("Enter");
    await expect(page).toHaveURL(/q=Tokyo/);
    await expect(page.getByRole("heading", { level: 1, name: "Tokyo" })).toBeVisible();
    await context.close();
  });

  test("explains when a city isn't found", async ({ page }) => {
    await page.goto("/?q=Atlantis");
    await expect(page.getByRole("heading", { name: /No place called/ })).toBeVisible();
  });

  test("uses the reader's exact location when allowed", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 31.5656, longitude: 74.3142 });
    await page.goto("/my-location");
    await page.getByRole("button", { name: "Use my exact location" }).click();
    await expect(page).toHaveURL(/\/weather\/lahore$/);
    await expect(page.getByRole("heading", { level: 1, name: "Lahore" })).toBeVisible();
  });

  test("has no horizontal scrolling on small screens", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.setExtraHTTPHeaders(VERCEL_ISLAMABAD);
    for (const path of ["/", "/weather/dera-ismail-khan", "/pakistan/khyber-pakhtunkhwa", "/air-quality", "/compare", "/compare/murree-vs-nathia-gali", "/air-quality/rahim-yar-khan", "/about", "/my-location", "/weather/nowhere"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
    }
  });

  test("the site-wide pages are on screen in the header, even on a phone", async ({ page }) => {
    await page.goto("/weather/lahore");
    const regions = page.getByRole("navigation", { name: "Regions of Pakistan" });
    for (const name of ["Air quality", "Compare"]) {
      await expect(regions.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    }
  });

  test("a skip link jumps to the forecast", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard navigation is a desktop concern");
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await skip.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });
});

test.describe("air quality history", () => {
  test("a city's last 30 days: summary, daily chart, hourly chart and the numbers", async ({ page }) => {
    await page.goto("/air-quality/lahore");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lahore air quality, last 30 days");
    await expect(page).toHaveTitle(/^Lahore AQI History/);
    await expect(page.getByText(/^Lahore's air averaged AQI \d+/)).toBeVisible();
    await expect(page.getByRole("img", { name: "Daily average AQI in Lahore for the last 30 days" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Hourly AQI in Lahore for the last 7 days" })).toBeVisible();
    await page.getByText("Show the numbers").click();
    const table = page.getByRole("region", { name: "Daily average air quality" });
    await expect(table.getByRole("row")).toHaveCount(31);
    // The sample data has two days with too few readings, shown as gaps rather than guesses.
    await expect(table.getByRole("cell", { name: "Not enough readings" })).toHaveCount(2);
    const regions = page.getByRole("navigation", { name: "Regions of Pakistan" });
    await expect(regions.getByRole("link", { name: "Air quality" })).toHaveAttribute("aria-current", "page");
  });

  test("the ranking and city pages link to each city's history", async ({ page }) => {
    await page.goto("/air-quality");
    await expect(page.getByRole("columnheader", { name: "Last 30 days" })).toBeAttached();
    await page.getByRole("link", { name: "Karachi air quality, last 30 days" }).click();
    await expect(page).toHaveURL(/\/air-quality\/karachi$/);
    await page.goto("/weather/multan");
    await expect(page.getByRole("link", { name: "Last 30 days" })).toHaveAttribute("href", "/air-quality/multan");
  });

  test("unknown cities get a real 404, and capitals redirect", async ({ request }) => {
    expect((await request.get("/air-quality/atlantis")).status()).toBe(404);
    const capital = await request.get("/air-quality/Lahore", { maxRedirects: 0 });
    expect(capital.status()).toBe(308);
    expect(capital.headers().location).toBe("/air-quality/lahore");
  });

  test("the hourly collector refuses anyone without GitHub's signed token", async ({ request }) => {
    const response = await request.post("/api/cron/air");
    expect(response.status()).toBe(401);
    expect((await request.post("/api/cron/air", { headers: { authorization: "Bearer forged" } })).status()).toBe(401);
  });
});

test.describe("rain map", () => {
  test("loads only when scrolled to, and switches layer and zoom", async ({ page }) => {
    const tiles: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/map/")) tiles.push(new URL(request.url()).pathname);
    });
    await page.goto("/weather/lahore");
    const map = page.getByRole("img", { name: "Rain map around Lahore" });
    await expect(map).toBeAttached();
    expect(tiles, "no tiles before the map is near the screen").toEqual([]);

    await map.scrollIntoViewIfNeeded();
    await expect(map.locator(".map-weather image").first()).toBeAttached();
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    expect(tiles.every((path) => /^\/api\/map\/rain\/7\/\d+\/\d+$/.test(path))).toBe(true);
    // Lahore's own tile at zoom 7.
    expect(tiles).toContain("/api/map/rain/7/90/52");

    await page.getByRole("button", { name: "Clouds" }).click();
    await expect(page.getByRole("img", { name: "Clouds map around Lahore" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Clouds" })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => tiles.some((path) => path.startsWith("/api/map/clouds/7/"))).toBe(true);

    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeDisabled();
    await expect.poll(() => tiles.some((path) => path.startsWith("/api/map/clouds/9/"))).toBe(true);
    await expectAccessible(page);
  });

  test("only for places in and around Pakistan", async ({ page }) => {
    await page.goto("/?q=Tokyo");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tokyo");
    await expect(page.getByRole("heading", { name: /Rain and clouds around/ })).toHaveCount(0);
  });

  test("the tile route refuses tiles the map doesn't use", async ({ request }) => {
    expect((await request.get("/api/map/rain/7/90/52")).status()).toBe(200);
    expect((await request.get("/api/map/rain/7/113/50")).status()).toBe(404);
    expect((await request.get("/api/map/wind/7/90/52")).status()).toBe(404);
  });
});

test.describe("compare", () => {
  test("shows two cities side by side", async ({ page }) => {
    await page.goto("/compare/lahore-vs-islamabad");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lahore vs Islamabad weather");
    await expect(page).toHaveTitle(/^Lahore vs Islamabad Weather Today/);
    const today = page.getByRole("region", { name: "Lahore and Islamabad today" });
    await expect(today.getByRole("columnheader", { name: "Lahore" })).toBeVisible();
    await expect(today.getByRole("columnheader", { name: "Islamabad" })).toBeVisible();
    await expect(today.getByRole("rowheader", { name: "Air quality (US AQI)" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Next five days" }).getByRole("row")).toHaveCount(6);
    await expect(page.getByRole("region", { name: "Average weather by month" }).getByRole("row")).toHaveCount(13);
    await expect(page.getByRole("link", { name: "Lahore", exact: true })).toHaveAttribute("href", "/weather/lahore");
    const regions = page.getByRole("navigation", { name: "Regions of Pakistan" });
    await expect(regions.getByRole("link", { name: "Compare" })).toHaveAttribute("aria-current", "page");
  });

  test("the picker opens the pair's page, bigger city first", async ({ page }) => {
    await page.goto("/compare");
    await page.getByLabel("First city").selectOption("murree");
    await page.getByLabel("Second city").selectOption("karachi");
    await page.getByRole("button", { name: "Compare" }).click();
    await expect(page).toHaveURL(/\/compare\/karachi-vs-murree$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Karachi vs Murree weather");
  });

  test("works without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/compare");
    await page.getByLabel("Second city").selectOption("peshawar");
    await page.getByRole("button", { name: "Compare" }).click();
    await expect(page).toHaveURL(/\/compare\/lahore-vs-peshawar$/);
    await context.close();
  });

  test("one address per pair, and a real 404 for unknown cities", async ({ request }) => {
    const swapped = await request.get("/compare/islamabad-vs-lahore", { maxRedirects: 0 });
    expect(swapped.status()).toBe(308);
    expect(swapped.headers().location).toBe("/compare/lahore-vs-islamabad");
    const same = await request.get("/compare?a=lahore&b=lahore", { maxRedirects: 0 });
    expect(same.headers().location).toBe("/weather/lahore");
    const fahrenheit = await request.get("/compare?a=karachi&b=lahore&units=imperial", { maxRedirects: 0 });
    expect(fahrenheit.headers().location).toBe("/compare/karachi-vs-lahore?units=imperial");
    expect((await request.get("/compare/lahore-vs-atlantis")).status()).toBe(404);
    expect((await request.get("/compare/lahore")).status()).toBe(404);
  });

  test("city pages link to comparisons, and popular pairs are in the sitemap", async ({ page, request }) => {
    await page.goto("/weather/sargodha");
    await expect(page.getByRole("link", { name: "Lahore", exact: true }).last()).toHaveAttribute(
      "href",
      "/compare/lahore-vs-sargodha",
    );
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/compare/lahore-vs-islamabad</loc>");
  });
});

test.describe("theme", () => {
  const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const LIGHT = "rgb(244, 246, 248)";
  const DARK = "rgb(14, 18, 23)";
  // The switch turns on once the page has hydrated, so wait for that before using it.
  const hydrated = (page: Page) => expect(page.getByRole("radio", { name: "Dark" })).toBeEnabled();
  const pick = async (page: Page, name: string) => {
    await hydrated(page);
    await page.locator("label", { hasText: name }).locator("svg").click();
  };

  test("follows the system by default, and changes with it", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.getByRole("radio", { name: "System" })).toBeChecked();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await background(page)).toBe(DARK);
    await page.emulateMedia({ colorScheme: "light" });
    expect(await background(page)).toBe(LIGHT);
    expect((await page.context().cookies()).map((c) => c.name)).not.toContain("skycast-theme");
  });

  test("a choice beats the system, and survives navigation and reloads", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await pick(page, "Dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await background(page)).toBe(DARK);
    await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", "#0B1530");

    const cookie = (await context.cookies()).find((c) => c.name === "skycast-theme");
    expect(cookie?.value).toBe("dark");
    expect(cookie?.sameSite).toBe("Lax");

    await page.locator(".city-grid a").first().click();
    await expect(page).toHaveURL(/\/weather\//);
    expect(await background(page)).toBe(DARK);
    await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();

    await page.reload();
    expect(await background(page)).toBe(DARK);
    await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  });

  test("light beats a dark system", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await pick(page, "Light");
    expect(await background(page)).toBe(LIGHT);
    await page.reload();
    expect(await background(page)).toBe(LIGHT);
  });

  test("going back to System forgets the choice", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await pick(page, "Light");
    await pick(page, "System");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await background(page)).toBe(DARK);
    expect((await context.cookies()).map((c) => c.name)).not.toContain("skycast-theme");
  });

  test("the server sends the right theme, so there's no flash", async ({ request }) => {
    const html = await (await request.get("/", { headers: { cookie: "skycast-theme=dark" } })).text();
    expect(html).toMatch(/<html[^>]*data-theme="dark"/);
    expect(html).toMatch(/<meta name="theme-color" content="#0B1530"/);
    expect(html).toMatch(/<meta name="color-scheme" content="dark"/);
    const plain = await (await request.get("/")).text();
    expect(plain).not.toMatch(/<html[^>]*data-theme=/);
    expect(plain).toContain('media="(prefers-color-scheme: dark)"');
  });

  test("ignores a tampered cookie", async ({ request }) => {
    const html = await (await request.get("/", { headers: { cookie: "skycast-theme=%22%3E%3Cscript%3E" } })).text();
    expect(html).not.toMatch(/<html[^>]*data-theme=/);
  });

  test("keeps other tabs in step", async ({ page, context }) => {
    await page.goto("/");
    const other = await context.newPage();
    await other.goto("/air-quality");
    await hydrated(other);
    await pick(page, "Dark");
    await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
    await other.close();
  });

  test("works from the keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "Keyboard navigation is a desktop concern");
    await page.goto("/");
    await hydrated(page);
    await page.getByRole("radio", { name: "System" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("is switched off without JavaScript, and still follows the system", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: "dark" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("radio", { name: "Dark" })).toBeDisabled();
    await context.close();
  });

  test("fits a small phone without scrolling sideways", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const brand = await page.locator(".brand").boundingBox();
    const toggle = await page.locator(".theme-switch").boundingBox();
    expect(toggle!.x).toBeGreaterThanOrEqual(brand!.x + brand!.width);
    expect(toggle!.y).toBeLessThan(brand!.y + brand!.height);
  });

  for (const scheme of ["light", "dark"] as const) {
    for (const path of ["/", "/weather/lahore", "/weather/gilgit", "/pakistan/punjab", "/air-quality", "/compare", "/compare/lahore-vs-islamabad", "/air-quality/lahore", "/about", "/weather/nowhere"]) {
      test(`no serious WCAG 2.1 AA issues in ${scheme} on ${path}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path);
        await expectAccessible(page);
      });
    }
  }
});

test.describe("accessibility", () => {
  for (const path of ["/", "/weather/lahore", "/weather/gilgit", "/pakistan/punjab", "/air-quality", "/about", "/?q=Tokyo", "/?q=Atlantis", "/weather/nowhere"]) {
    test(`no serious WCAG 2.1 AA issues on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectAccessible(page);
    });
  }

  test("no serious issues with search suggestions open", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Search for a city" }).fill("Lon");
    await expect(page.getByRole("option")).toHaveCount(2);
    await expectAccessible(page);
  });
});

test.describe("SEO", () => {
  test("home page targets Pakistan weather", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Pakistan Weather Today: Forecast for 50 Cities · Skycast");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Live Pakistan weather/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://getskycast.vercel.app");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-PK");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_PK");
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(data["@graph"].map((item: { "@type": string }) => item["@type"])).toEqual(["WebSite", "WebApplication", "SoftwareSourceCode"]);
  });

  test("every kind of page has its own title, canonical URL and social card", async ({ page }) => {
    const pages = [
      ["/weather/lahore", "Lahore Weather Today: Hourly & 5-Day Forecast · Skycast"],
      ["/pakistan/punjab", "Punjab Weather Today: Live Forecast by City · Skycast"],
      ["/air-quality", "Pakistan AQI Today: Live Air Quality by City · Skycast"],
      ["/about", "About and Data Sources · Skycast"],
    ];
    for (const [path, title] of pages) {
      await page.goto(path);
      await expect(page, path).toHaveTitle(title);
      await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute("href", `https://getskycast.vercel.app${path}`);
      await expect(page.locator('meta[name="robots"]'), path).toHaveCount(0);
      await expect(page.locator('meta[property="og:title"]'), path).toHaveAttribute("content", title);
      await expect(page.locator('meta[property="og:site_name"]'), path).toHaveAttribute("content", "Skycast");
      await expect(page.locator('meta[name="twitter:title"]'), path).toHaveAttribute("content", title);
    }
  });

  test("pages without a card of their own get the site's", async ({ page }) => {
    for (const path of ["/about", "/my-location"]) {
      await page.goto(path);
      await expect(page.locator('meta[property="og:image"]'), path).toHaveAttribute("content", /\/opengraph-image$/);
    }
    await page.goto("/weather/lahore");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/weather\/lahore\/opengraph-image/);
    for (const path of ["/air-quality/lahore", "/compare/lahore-vs-islamabad"]) {
      await page.goto(path);
      await expect(page.locator('meta[property="og:image"]'), path).toHaveAttribute("content", new RegExp(`${path}/opengraph-image`));
    }
  });

  test("titles and descriptions fit in search results", async ({ request }) => {
    const attribute = (html: string, pattern: RegExp) => pattern.exec(html)?.[1].replace(/&amp;/g, "&").replace(/&#x27;/g, "'") ?? "";
    for (const path of ["/", "/my-location", "/air-quality", "/pakistan/khyber-pakhtunkhwa", "/weather/dera-ismail-khan", "/air-quality/dera-ismail-khan", "/compare/islamabad-vs-rawalpindi"]) {
      const html = await (await request.get(path)).text();
      const title = attribute(html, /<title>([^<]+)/);
      const description = attribute(html, /<meta name="description" content="([^"]+)/);
      expect(title.length, `${path}: ${title}`).toBeGreaterThan(20);
      expect(title.length, `${path}: ${title}`).toBeLessThanOrEqual(60);
      expect(description.length, `${path}: ${description}`).toBeGreaterThan(80);
      expect(description.length, `${path}: ${description}`).toBeLessThanOrEqual(160);
    }
  });

  test("the air quality ranking is a list in structured data, in the order on screen", async ({ page }) => {
    await page.goto("/air-quality");
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    const list = data["@graph"].find((item: { "@type": string }) => item["@type"] === "ItemList");
    expect(list.itemListElement).toHaveLength(50);
    expect(list.itemListElement[0].name).toBe(await page.locator(".aqi-table tbody tr td a").first().textContent());
  });

  test("addresses with capitals go to the real page", async ({ request }) => {
    const response = await request.get("/weather/Lahore", { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toMatch(/\/weather\/lahore$/);
  });

  test("city pages describe the place in structured data", async ({ page }) => {
    await page.goto("/weather/lahore");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /لاہور کا موسم/);
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    const [, webPage, crumbs] = data["@graph"];
    expect(webPage.about["@type"]).toBe("City");
    expect(webPage.about.alternateName).toBe("لاہور");
    expect(webPage.about.geo.latitude).toBe(31.566);
    expect(webPage.about.containedInPlace.name).toBe("Punjab");
    expect(crumbs.itemListElement.map((item: { name: string }) => item.name)).toEqual(["Pakistan", "Punjab", "Lahore"]);
  });

  test("lookups and the °F view stay out of the index", async ({ page }) => {
    for (const path of ["/?q=Tokyo", "/?lat=51.5&lon=-0.12", "/?units=imperial", "/weather/lahore?units=imperial", "/pakistan/sindh?units=imperial"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/);
    }
  });

  test("searching for a listed city redirects to its page and keeps the units", async ({ request }) => {
    const plain = await request.get("/?q=Lahore", { maxRedirects: 0 });
    expect(plain.status()).toBe(307);
    expect(plain.headers().location).toMatch(/\/weather\/lahore$/);
    const imperial = await request.get("/?q=karachi&units=imperial", { maxRedirects: 0 });
    expect(imperial.headers().location).toMatch(/\/weather\/karachi\?units=imperial$/);
  });

  test("old world city pages redirect to a search", async ({ request }) => {
    const response = await request.get("/weather/new-york", { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toMatch(/\/\?q=New\+York$/);
  });

  test("every link on the home page works", async ({ page, request }) => {
    await page.goto("/");
    const hrefs = await page.locator('main a[href^="/"], footer a[href^="/"], .regions a[href^="/"]').evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")!),
    );
    const unique = [...new Set(hrefs)];
    expect(unique.length).toBeGreaterThan(55);
    for (const href of unique) expect((await request.get(href)).status(), href).toBe(200);
  });

  test("keeps the Google Search Console verification file", async ({ request }) => {
    // Removing this file loses ownership of the site in Search Console.
    const response = await request.get("/google4adfdcaade9a40a0.html");
    expect(response.status()).toBe(200);
    expect((await response.text()).trim()).toBe("google-site-verification: google4adfdcaade9a40a0.html");
  });

  test("unknown cities return a real 404", async ({ request }) => {
    expect(await (await request.get("/no-such-page")).text()).toContain("<title>Page not found · Skycast</title>");
    expect((await request.get("/weather/atlantis")).status()).toBe(404);
    expect((await request.get("/pakistan/atlantis")).status()).toBe(404);
    expect((await request.get("/no-such-page")).status()).toBe(404);
  });

  test("serves sitemap, robots, manifest, icons and social images", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/weather/skardu</loc>");
    expect(sitemap).toContain("/pakistan/balochistan</loc>");
    expect(sitemap).toContain("/air-quality</loc>");
    expect(sitemap).toContain("/my-location</loc>");
    expect(sitemap).toContain("/compare</loc>");
    expect(sitemap).toContain("/air-quality/lahore</loc>");
    // Home, air quality, compare, my location, about, 6 provinces, 50 cities with a weather and an air history
    // page each, and 16 popular pairs.
    expect(sitemap.match(/<loc>/g)?.length).toBe(127);
    expect(sitemap).not.toContain("<lastmod>");

    // Browsers and crawlers ask for /favicon.ico whatever the page declares.
    const favicon = await request.get("/favicon.ico");
    expect(favicon.status()).toBe(200);

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Sitemap:");

    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest.short_name).toBe("Skycast");
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toContain("512x512");

    for (const path of [
      "/opengraph-image",
      "/weather/skardu/opengraph-image/card",
      "/pakistan/sindh/opengraph-image/card",
      "/air-quality/opengraph-image",
      "/air-quality/skardu/opengraph-image/card",
      "/compare/lahore-vs-islamabad/opengraph-image/card",
      // Not a popular pair, so drawn on request.
      "/compare/lahore-vs-quetta/opengraph-image/card",
      "/apple-icon",
      "/pwa-icon/192",
      "/pwa-icon/512",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(response.headers()["content-type"], path).toBe("image/png");
    }
  });
});

test.describe("security", () => {
  // A prerendered page can't carry the nonce, so the policy would block all of its scripts.
  for (const path of ["/", "/weather/lahore", "/pakistan/punjab", "/air-quality", "/about"]) {
    test(`${path} carries the CSP nonce on its scripts`, async ({ request }) => {
      const response = await request.get(path);
      const nonce = /'nonce-([^']+)'/.exec(response.headers()["content-security-policy"])?.[1];
      expect(nonce).toBeTruthy();
      expect(await response.text()).toContain(`nonce="${nonce}"`);
    });
  }

  test("sends a strict security policy and keeps the key off the page", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("script-src 'self' 'nonce-");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["permissions-policy"]).toContain("geolocation=(self)");
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(await response.text()).not.toContain("appid");
  });

  test("the places API validates input", async ({ request }) => {
    expect((await request.get("/api/places?q=x")).status()).toBe(400);
    expect((await request.get(`/api/places?q=${"a".repeat(81)}`)).status()).toBe(400);
    const ok = await request.get("/api/places?q=Tok");
    expect(ok.status()).toBe(200);
    expect((await ok.json()).places[0].name).toBe("Tokyo");
    expect(ok.headers()["cache-control"]).toContain("s-maxage");
  });
});
