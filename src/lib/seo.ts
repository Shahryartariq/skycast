import type { Metadata } from "next";

import { cityPath, provinceBySlug, provincePath, type City, type Province } from "./cities";
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME, SOURCE_URL, siteUrl } from "./site";

const DEFAULT_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE_NAME}: Pakistan weather` };

/** Search results cut titles at about 60 characters and descriptions at about 160. */
const TITLE_LIMIT = 60;
const DESCRIPTION_LIMIT = 160;

/** Adds the brand when it fits. The page's own words matter more, so a long city name keeps them instead. */
export function brandTitle(title: string): string {
  const branded = `${title} · ${SITE_NAME}`;
  return branded.length <= TITLE_LIMIT ? branded : title;
}

/** The first description short enough to show whole, fullest first. */
export function fitDescription(...options: string[]): string {
  return options.find((option) => option.length <= DESCRIPTION_LIMIT) ?? options[options.length - 1];
}

/**
 * Everything a page needs for search and sharing, set together. Next.js replaces `openGraph`
 * and `twitter` as whole objects, so setting only part of them would lose the rest.
 */
export function pageMeta({
  title,
  description,
  path,
  noindex = false,
  siteImage = false,
}: {
  /** The full title, brand included. */
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  /** For pages without an opengraph-image file of their own: use the site-wide card. */
  siteImage?: boolean;
}): Metadata {
  const images = siteImage ? [DEFAULT_IMAGE] : undefined;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    robots: noindex ? { index: false, follow: true } : undefined,
    // Setting `images` at all, even to undefined, would hide a route's own opengraph-image file.
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_PK", title, description, url: path, ...(images && { images }) },
    twitter: { card: "summary_large_image", title, description, ...(images && { images: images.map((image) => image.url) }) },
  };
}

const absolute = (path: string) => new URL(path, siteUrl()).toString();

const PAKISTAN = { "@type": "Country", name: "Pakistan", identifier: "PK" };

function breadcrumbs(trail: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(({ name, path }, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: absolute(path),
    })),
  };
}

/** What a page is, for structured data and the breadcrumb on screen. */
export function cityTrail(city: City) {
  const province = city.province && provinceBySlug(city.province);
  return [
    { name: "Pakistan", path: "/" },
    ...(province ? [{ name: province.name, path: provincePath(province) }] : []),
    { name: city.name, path: cityPath(city) },
  ];
}

export function provinceTrail(province: Province) {
  return [
    { name: "Pakistan", path: "/" },
    { name: province.name, path: provincePath(province) },
  ];
}

/** Who makes Skycast: one entity, defined once per page and pointed at by its @id. */
const author = () => ({
  "@type": "Person",
  "@id": `${absolute("/about")}#author`,
  name: AUTHOR.name,
  url: absolute("/about"),
  sameAs: [AUTHOR.url],
});

const authorRef = () => ({ "@id": author()["@id"] });

const website = () => ({
  "@type": "WebSite",
  "@id": `${absolute("/")}#website`,
  name: SITE_NAME,
  url: absolute("/"),
  description: SITE_DESCRIPTION,
  inLanguage: "en-PK",
  publisher: author(),
});

const webPage = (path: string, name: string, description: string, about: object, type = "WebPage") => ({
  "@type": type,
  "@id": `${absolute(path)}#webpage`,
  name,
  description,
  url: absolute(path),
  inLanguage: "en-PK",
  isPartOf: { "@id": `${absolute("/")}#website` },
  about,
});

export function homeSchema() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        ...website(),
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${absolute("/")}?q={search_term_string}` },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "WebApplication",
        name: SITE_NAME,
        url: absolute("/"),
        applicationCategory: "WeatherApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires a modern web browser",
        offers: { "@type": "Offer", price: "0", priceCurrency: "PKR" },
        author: authorRef(),
      },
      {
        "@type": "SoftwareSourceCode",
        name: `${SITE_NAME} source code`,
        codeRepository: SOURCE_URL,
        programmingLanguage: "TypeScript",
        author: authorRef(),
      },
    ],
  };
}

/** `updated` is when the readings on the page were taken, in Unix seconds: the time shown under the city's name. */
export function citySchema(city: City, description: string, updated?: number) {
  const province = city.province && provinceBySlug(city.province);
  return {
    "@context": "https://schema.org",
    "@graph": [
      website(),
      {
        ...webPage(cityPath(city), `${city.name} weather`, description, {
          "@type": "City",
          name: city.name,
          alternateName: city.nameUr,
          geo: { "@type": "GeoCoordinates", latitude: city.lat, longitude: city.lon },
          containedInPlace: province
            ? { "@type": "AdministrativeArea", name: province.name, containedInPlace: PAKISTAN }
            : PAKISTAN,
        }),
        ...(updated !== undefined && { dateModified: new Date(updated * 1000).toISOString() }),
      },
      breadcrumbs(cityTrail(city)),
    ],
  };
}

export function provinceSchema(province: Province, description: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      website(),
      webPage(provincePath(province), `${province.name} weather`, description, {
        "@type": "AdministrativeArea",
        name: province.name,
        alternateName: province.nameUr,
        containedInPlace: PAKISTAN,
      }),
      breadcrumbs(provinceTrail(province)),
    ],
  };
}

export function simplePageSchema(path: string, name: string, description: string, type?: "AboutPage") {
  return {
    "@context": "https://schema.org",
    "@graph": [
      website(),
      webPage(path, name, description, type === "AboutPage" ? { "@id": `${absolute("/")}#website` } : PAKISTAN, type),
      breadcrumbs([
        { name: "Pakistan", path: "/" },
        { name, path },
      ]),
    ],
  };
}

/** The air quality ranking, as the ordered list it is on screen: worst air first. */
export function airRankingSchema(name: string, description: string, ranked: City[]) {
  const page = simplePageSchema("/air-quality", name, description);
  if (ranked.length === 0) return page;
  return {
    ...page,
    "@graph": [
      ...page["@graph"],
      {
        "@type": "ItemList",
        name: "Pakistani cities ranked by air quality, worst first",
        numberOfItems: ranked.length,
        itemListElement: ranked.map((city, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: city.name,
          url: absolute(cityPath(city)),
        })),
      },
    ],
  };
}

export function compareTrail(a: City, b: City, path: string) {
  return [
    { name: "Pakistan", path: "/" },
    { name: "Compare", path: "/compare" },
    { name: `${a.name} vs ${b.name}`, path },
  ];
}

const cityThing = (city: City) => ({
  "@type": "City",
  name: city.name,
  alternateName: city.nameUr,
  geo: { "@type": "GeoCoordinates", latitude: city.lat, longitude: city.lon },
  containedInPlace: PAKISTAN,
});

export function compareSchema(a: City, b: City, path: string, description: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      website(),
      { ...webPage(path, `${a.name} vs ${b.name} weather`, description, cityThing(a)), mentions: cityThing(b) },
      breadcrumbs(compareTrail(a, b, path)),
    ],
  };
}

export const airHistoryPath = (city: Pick<City, "slug">) => `/air-quality/${city.slug}`;

export function airHistoryTrail(city: City) {
  return [
    { name: "Pakistan", path: "/" },
    { name: "Air quality", path: "/air-quality" },
    { name: city.name, path: airHistoryPath(city) },
  ];
}

export function airHistorySchema(city: City, description: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      website(),
      webPage(airHistoryPath(city), `${city.name} air quality history`, description, {
        "@type": "City",
        name: city.name,
        alternateName: city.nameUr,
        geo: { "@type": "GeoCoordinates", latitude: city.lat, longitude: city.lon },
        containedInPlace: PAKISTAN,
      }),
      breadcrumbs(airHistoryTrail(city)),
    ],
  };
}
