import { COMPARE_PATH, comparePath, parsePair, popularPairs } from "@/lib/compare";
import { OG_SIZE, ogImage } from "@/lib/og";

/** The build also asks for the images' metadata without a pair. */
type Params = { pair?: string };

const citiesOf = (pair = "") => {
  const lookup = parsePair(pair);
  return lookup.kind === "ok" ? lookup : null;
};

/** The popular pairs are drawn at build time, the rest when someone first shares them. */
export function generateStaticParams() {
  return popularPairs().map(([a, b]) => ({ pair: comparePath(a, b).slice(COMPARE_PATH.length + 1) }));
}

export async function generateImageMetadata({ params }: { params: Params | Promise<Params> }) {
  const cities = citiesOf((await params).pair);
  return [
    {
      id: "card",
      alt: cities ? `${cities.a.name} and ${cities.b.name} weather compared on Skycast` : "Pakistan weather compared on Skycast",
      size: OG_SIZE,
      contentType: "image/png",
    },
  ];
}

export default async function Image({ params }: { params: Promise<Params> }) {
  const cities = citiesOf((await params).pair);
  if (!cities) return ogImage("Compare weather", "Any two Pakistani cities, side by side");
  return ogImage(`${cities.a.name} vs ${cities.b.name}`, "Weather, air quality and climate side by side");
}
