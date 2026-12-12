/**
 * Vercel Serverless Function — Feed Oficial do Instagram (Meta Graph API)
 *
 * Segurança:
 * - Credenciais ficam exclusivamente em variáveis de ambiente na Vercel:
 *     INSTAGRAM_ACCESS_TOKEN
 *     INSTAGRAM_USER_ID
 * - Nunca expõe tokens, stack traces ou erros internos da Meta ao navegador.
 * - Retorna apenas os campos mínimos necessários para renderizar o perfil e os 4 últimos posts.
 * - Sem dados inventados/mockados: se não estiver configurado, retorna `configured: false`.
 */

const GRAPH_API_VERSION = "v21.0";
const MAX_POSTS = 4;

function isSafeHttpsUrl(url) {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  // Cache na borda da Vercel (15 min) para rapidez e proteção contra rate limit da Meta
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=1800");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const beholdUrl = process.env.INSTAGRAM_BEHOLD_URL;
  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID;

  // Modo rápido opcional: Behold.so JSON Feed (HTTPS estrito para feeds.behold.so)
  if (beholdUrl && /^https:\/\/feeds\.behold\.so\/[A-Za-z0-9_-]+$/i.test(beholdUrl.trim())) {
    try {
      const bRes = await fetch(beholdUrl.trim());
      if (!bRes.ok) {
        return res.status(200).json({ configured: true, unavailable: true, profile: null, posts: [] });
      }
      const bData = await bRes.json();
      const rawPosts = Array.isArray(bData.posts) ? bData.posts.slice(0, MAX_POSTS) : (Array.isArray(bData) ? bData.slice(0, MAX_POSTS) : []);
      const safePosts = rawPosts
        .map((item) => {
          const imageUrl = item.mediaType === "VIDEO" ? (item.thumbnailUrl || item.mediaUrl) : item.mediaUrl;
          if (!isSafeHttpsUrl(imageUrl) || !isSafeHttpsUrl(item.permalink)) return null;
          return {
            id: String(item.id || ""),
            media_type: String(item.mediaType || "IMAGE"),
            image_url: imageUrl,
            permalink: item.permalink,
            caption: typeof item.caption === "string" ? item.caption.trim().slice(0, 120) : "",
            timestamp: typeof item.timestamp === "string" ? item.timestamp : null
          };
        })
        .filter(Boolean);

      const safeProfile = bData.username ? {
        username: String(bData.username),
        profile_picture_url: isSafeHttpsUrl(bData.profilePictureUrl) ? bData.profilePictureUrl : null,
        followers_count: Number.isFinite(Number(bData.followersCount)) ? Number(bData.followersCount) : null,
        media_count: null
      } : null;

      return res.status(200).json({ configured: true, unavailable: false, profile: safeProfile, posts: safePosts });
    } catch {
      return res.status(200).json({ configured: true, unavailable: true, profile: null, posts: [] });
    }
  }

  if (!accessToken || !userId) {
    return res.status(200).json({
      configured: false,
      unavailable: false,
      profile: null,
      posts: []
    });
  }

  try {
    const baseUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(userId)}`;

    const profileUrl = new URL(baseUrl);
    profileUrl.searchParams.set("fields", "username,profile_picture_url,followers_count,media_count");
    profileUrl.searchParams.set("access_token", accessToken);

    const mediaUrl = new URL(`${baseUrl}/media`);
    mediaUrl.searchParams.set("fields", "id,media_type,media_url,thumbnail_url,permalink,caption,timestamp");
    mediaUrl.searchParams.set("limit", String(MAX_POSTS));
    mediaUrl.searchParams.set("access_token", accessToken);

    const [profileRes, mediaRes] = await Promise.all([
      fetch(profileUrl.toString()),
      fetch(mediaUrl.toString())
    ]);

    if (!profileRes.ok || !mediaRes.ok) {
      console.error("[instagram-api] Falha ao consultar Graph API:", {
        profileStatus: profileRes.status,
        mediaStatus: mediaRes.status
      });
      return res.status(200).json({
        configured: true,
        unavailable: true,
        profile: null,
        posts: []
      });
    }

    const profileData = await profileRes.json();
    const mediaData = await mediaRes.json();

    const safeProfile = {
      username: typeof profileData.username === "string" ? profileData.username : "manobarber_oficial",
      profile_picture_url: isSafeHttpsUrl(profileData.profile_picture_url) ? profileData.profile_picture_url : null,
      followers_count: Number.isFinite(Number(profileData.followers_count)) ? Number(profileData.followers_count) : null,
      media_count: Number.isFinite(Number(profileData.media_count)) ? Number(profileData.media_count) : null
    };

    const rawPosts = Array.isArray(mediaData.data) ? mediaData.data.slice(0, MAX_POSTS) : [];
    const safePosts = rawPosts
      .map((item) => {
        const imageUrl = item.media_type === "VIDEO" ? item.thumbnail_url : item.media_url;
        if (!isSafeHttpsUrl(imageUrl) || !isSafeHttpsUrl(item.permalink)) {
          return null;
        }
        const caption = typeof item.caption === "string" ? item.caption.trim().slice(0, 120) : "";
        return {
          id: String(item.id || ""),
          media_type: String(item.media_type || "IMAGE"),
          image_url: imageUrl,
          permalink: item.permalink,
          caption,
          timestamp: typeof item.timestamp === "string" ? item.timestamp : null
        };
      })
      .filter(Boolean);

    return res.status(200).json({
      configured: true,
      unavailable: false,
      profile: safeProfile,
      posts: safePosts
    });
  } catch (err) {
    console.error("[instagram-api] Erro interno inesperado:", err && err.name ? err.name : "unknown");
    return res.status(200).json({
      configured: true,
      unavailable: true,
      profile: null,
      posts: []
    });
  }
};
