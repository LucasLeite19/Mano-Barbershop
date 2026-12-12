import { NextResponse } from "next/server";
import { BARBERSHOP } from "@/config/barbershop";

function formatDateBR(isoTimestamp: unknown): string | null {
  if (typeof isoTimestamp !== "string") return null;
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BARBERSHOP.timezone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(dt);
}

export async function GET() {
  // Cache semanal na CDN da Vercel (7 dias)
  const headers = {
    "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400"
  };

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;

  if (!apiKey || !placeId) {
    return NextResponse.json(
      { configured: false, unavailable: false, rating: null, user_rating_count: null, google_maps_uri: BARBERSHOP.googleMapsUrl, reviews: [] },
      { headers }
    );
  }

  try {
    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=pt-BR`;
    const response = await fetch(url, {
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri"
      },
      next: { revalidate: 604800 }
    });

    if (!response.ok) {
      return NextResponse.json(
        { configured: true, unavailable: true, rating: null, user_rating_count: null, google_maps_uri: BARBERSHOP.googleMapsUrl, reviews: [] },
        { headers }
      );
    }

    const data = await response.json();
    const rawReviews = Array.isArray(data.reviews) ? data.reviews : [];

    const sortedReviews = rawReviews
      .slice()
      .sort((a: { publishTime?: string }, b: { publishTime?: string }) => new Date(b.publishTime || 0).getTime() - new Date(a.publishTime || 0).getTime())
      .map((rev: Record<string, unknown>) => {
        const textObj = rev.text as { text?: string } | undefined;
        const origObj = rev.originalText as { text?: string } | undefined;
        const text = typeof textObj?.text === "string" ? textObj.text.trim() : typeof origObj?.text === "string" ? origObj.text.trim() : "";
        if (!text) return null;
        const authorObj = rev.authorAttribution as { displayName?: string } | undefined;
        return {
          authorName: typeof authorObj?.displayName === "string" ? authorObj.displayName.trim() : "Cliente Google",
          rating: Number.isFinite(Number(rev.rating)) ? Math.min(5, Math.max(1, Number(rev.rating))) : 5,
          text,
          relativeTime: typeof rev.relativePublishTimeDescription === "string" ? rev.relativePublishTimeDescription.trim() : null,
          publishDate: formatDateBR(rev.publishTime)
        };
      })
      .filter(Boolean);

    const safeMapsUri =
      typeof data.googleMapsUri === "string" && data.googleMapsUri.startsWith("https://")
        ? data.googleMapsUri
        : BARBERSHOP.googleMapsUrl;

    return NextResponse.json(
      {
        configured: true,
        unavailable: false,
        rating: Number.isFinite(Number(data.rating)) ? Number(data.rating) : null,
        user_rating_count: Number.isFinite(Number(data.userRatingCount)) ? Number(data.userRatingCount) : null,
        google_maps_uri: safeMapsUri,
        reviews: sortedReviews
      },
      { headers }
    );
  } catch {
    return NextResponse.json(
      { configured: true, unavailable: true, rating: null, user_rating_count: null, google_maps_uri: BARBERSHOP.googleMapsUrl, reviews: [] },
      { headers }
    );
  }
}
