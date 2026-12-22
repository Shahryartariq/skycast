import type { MetadataRoute } from "next";

import { CITIES, PROVINCES, cityPath, provincePath } from "@/lib/cities";
import { comparePath, popularPairs } from "@/lib/compare";
import { airHistoryPath } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

/**
 * Every page we want found. No `lastModified`: the weather changes every few minutes, so the only
 * date we could give is the build's, the same for every page, and search engines ignore dates like that.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const paths = [
    "/",
    "/air-quality",
    "/compare",
    "/my-location",
    "/about",
    ...PROVINCES.map(provincePath),
    ...CITIES.map(cityPath),
    ...CITIES.map(airHistoryPath),
    ...popularPairs().map(([a, b]) => comparePath(a, b)),
  ];
  return paths.map((path) => ({ url: new URL(path, base).toString() }));
}
