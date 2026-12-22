import { cityBySlug, CITIES } from "@/lib/cities";
import { OG_SIZE, ogImage } from "@/lib/og";

type Params = { city: string };

export function generateStaticParams() {
  return CITIES.map((city) => ({ city: city.slug }));
}

/** One card per city, with alt text that names it. */
export async function generateImageMetadata({ params }: { params: Params | Promise<Params> }) {
  const city = cityBySlug((await params).city);
  return [
    {
      id: "card",
      alt: city ? `${city.name} air quality for the last 30 days on Skycast` : "Pakistan air quality on Skycast",
      size: OG_SIZE,
      contentType: "image/png",
    },
  ];
}

export default async function Image({ params }: { params: Promise<Params> }) {
  const city = cityBySlug((await params).city);
  if (!city) return ogImage("Pakistan air quality", "AQI by city");
  return ogImage(`${city.name} air quality`, "Daily and hourly AQI for the last 30 days");
}
