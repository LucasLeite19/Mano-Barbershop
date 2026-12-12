/**
 * Vercel Serverless Function — Avaliações Reais do Google (Places API New)
 *
 * Segurança:
 * - Credenciais ficam exclusivamente em variáveis de ambiente na Vercel:
 *     GOOGLE_PLACES_API_KEY
 *     GOOGLE_PLACE_ID
 * - Nunca expõe chave de API, stack trace ou erros internos ao navegador.
 * - Retorna apenas os campos mínimos necessários (nota, total e até 5 avaliações com data).
 */

function formatDateBR(isoTimestamp) {
  if (typeof isoTimestamp !== "string") return null;
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(dt);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  // Cache semanal na CDN da Vercel (7 dias) — lê automaticamente 1x por semana com custo zero no crédito gratuito
  res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;

  if (!apiKey || !placeId) {
    return res.status(200).json({
      configured: false,
      unavailable: false,
      rating: null,
      user_rating_count: null,
      reviews: []
    });
  }

  try {
    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=pt-BR`;
    const response = await fetch(url, {
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri"
      }
    });

    if (!response.ok) {
      console.error("[google-reviews-api] Falha na Places API:", { status: response.status });
      return res.status(200).json({
        configured: true,
        unavailable: true,
        rating: null,
        user_rating_count: null,
        reviews: []
      });
    }

    const data = await response.json();
    const rawReviews = Array.isArray(data.reviews) ? data.reviews : [];

    // Ordena das mais recentes para as mais antigas
    const sortedReviews = rawReviews
      .slice()
      .sort((a, b) => new Date(b.publishTime || 0) - new Date(a.publishTime || 0))
      .map((rev) => {
        const text = rev.text && typeof rev.text.text === "string"
          ? rev.text.text.trim()
          : (rev.originalText && typeof rev.originalText.text === "string" ? rev.originalText.text.trim() : "");
        if (!text) return null;
        return {
          author_name: rev.authorAttribution && typeof rev.authorAttribution.displayName === "string"
            ? rev.authorAttribution.displayName.trim()
            : "Cliente Google",
          rating: Number.isFinite(Number(rev.rating)) ? Math.min(5, Math.max(1, Number(rev.rating))) : 5,
          text,
          relative_time: typeof rev.relativePublishTimeDescription === "string" ? rev.relativePublishTimeDescription.trim() : null,
          publish_date: formatDateBR(rev.publishTime)
        };
      })
      .filter(Boolean);

    const safeMapsUri = typeof data.googleMapsUri === "string" && data.googleMapsUri.startsWith("https://")
      ? data.googleMapsUri
      : "https://maps.app.goo.gl/rQvK6eYVbVnEfx7bA?g_st=ac";

    return res.status(200).json({
      configured: true,
      unavailable: false,
      rating: Number.isFinite(Number(data.rating)) ? Number(data.rating) : null,
      user_rating_count: Number.isFinite(Number(data.userRatingCount)) ? Number(data.userRatingCount) : null,
      google_maps_uri: safeMapsUri,
      reviews: sortedReviews
    });
  } catch (err) {
    console.error("[google-reviews-api] Erro interno inesperado:", err && err.name ? err.name : "unknown");
    return res.status(200).json({
      configured: true,
      unavailable: true,
      rating: null,
      user_rating_count: null,
      reviews: []
    });
  }
};
