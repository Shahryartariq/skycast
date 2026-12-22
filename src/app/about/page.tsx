import type { Metadata } from "next";
import { connection } from "next/server";

import { Breadcrumbs, Shell } from "@/components/Shell";
import { measurementId } from "@/lib/analytics";
import { CITIES } from "@/lib/cities";
import { CLIMATE_PERIOD } from "@/lib/climate";
import { pageMeta, simplePageSchema } from "@/lib/seo";
import { AUTHOR, SITE_NAME, SOURCE_URL, jsonLd } from "@/lib/site";

const PATH = "/about";
const DESCRIPTION =
  "How Skycast works: where its Pakistan weather, air quality and climate data come from, how often it updates, and what its limits are.";

export const metadata: Metadata = pageMeta({ title: `About and Data Sources · ${SITE_NAME}`, description: DESCRIPTION, path: PATH, siteImage: true });

export default async function AboutPage() {
  await connection(); // Rendered per request: a prerendered page can't carry the CSP nonce.
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(simplePageSchema(PATH, "About Skycast", DESCRIPTION, "AboutPage")) }}
      />
      <Shell sky="clear">
        <div className="sky sky-flush">
          <Breadcrumbs
            trail={[
              { name: "Pakistan", path: "/" },
              { name: "About", path: PATH },
            ]}
          />
          <section className="simple-hero" aria-labelledby="about-title">
            <h1 id="about-title">About Skycast</h1>
            <p>
              A free, ad-free weather site for Pakistan, covering {CITIES.length} cities, hill stations and valleys.
            </p>
          </section>
        </div>

        <section className="section" aria-labelledby="sources-title">
          <h2 id="sources-title">Where the data comes from</h2>
          <dl className="facts-list">
            <div>
              <dt>Current weather and forecasts</dt>
              <dd>
                From OpenWeather. Current conditions refresh every 10 minutes and the forecast every 30 minutes, in
                3-hour steps for the next 5 days.
              </dd>
            </div>
            <div>
              <dt>Air quality</dt>
              <dd>
                PM2.5 from OpenWeather&apos;s air pollution model, refreshed hourly and converted to the US AQI scale.
                These are model estimates, not readings from local monitors.
              </dd>
            </div>
            <div>
              <dt>Climate averages</dt>
              <dd>
                Daily ERA5 reanalysis for {CLIMATE_PERIOD}, from Open-Meteo under CC BY 4.0, averaged by month for each
                city.
              </dd>
            </div>
            <div>
              <dt>City notes</dt>
              <dd>Written by hand for each place.</dd>
            </div>
          </dl>
        </section>

        <section className="section" aria-labelledby="limits-title">
          <h2 id="limits-title">What to keep in mind</h2>
          <p className="prose">
            Skycast isn&apos;t an official warning service. For flood, heat wave and storm alerts, follow the{" "}
            <a href="https://www.pmd.gov.pk/" rel="noopener">
              Pakistan Meteorological Department
            </a>{" "}
            and the{" "}
            <a href="https://www.ndma.gov.pk/" rel="noopener">
              National Disaster Management Authority
            </a>
            .
          </p>
          <p className="prose">
            Mountain weather is hard to model. Forecasts for high valleys can miss local conditions, and climate
            averages can run several degrees cool there. Rainfall averages are left out for places in deep valleys or
            beside high ground, because the model overstates them.
          </p>
          <p className="prose">
            The map on the home page follows Pakistan&apos;s official political map, which shows Jammu and Kashmir as
            disputed territory, with its final status to be decided under the relevant UN Security Council resolutions.
            The outline is drawn from Natural Earth data and simplified to show where cities are.
          </p>
        </section>

        <section className="section" aria-labelledby="privacy-title">
          <h2 id="privacy-title">Privacy</h2>
          <ul className="prose prose-list">
            <li>No ads and no accounts.</li>
            <li>
              “Weather at my location” uses the approximate place your IP address points to. Vercel, the host, looks
              this up for every request. Skycast doesn&apos;t store it.
            </li>
            <li>Only coordinates rounded to about 1 km are sent to OpenWeather to get a forecast.</li>
            <li>Two cookies remember your theme and °C or °F choice, if you change them.</li>
            {measurementId() !== null && (
              <li>Visits are counted with Google Analytics. Your IP address and location are never sent to it.</li>
            )}
          </ul>
        </section>

        <section className="section" aria-labelledby="who-title">
          <h2 id="who-title">Who made it</h2>
          <p className="prose">
            Skycast is built and maintained by{" "}
            <a href={AUTHOR.url} rel="noopener">
              {AUTHOR.name}
            </a>
            . The{" "}
            <a href={SOURCE_URL} rel="noopener">
              source code
            </a>{" "}
            is on GitHub.
          </p>
        </section>
      </Shell>
    </>
  );
}
