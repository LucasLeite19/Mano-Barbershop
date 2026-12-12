import { NextResponse } from "next/server";

const GRAPH_API_VERSION = "v21.0";
const MAX_POSTS = 4;

function isSafeHttpsUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  const headers = {
    "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800"
  };

  const beholdUrl = process.env.INSTAGRAM_BEHOLD_URL;
  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID;

  if (beholdUrl && /^https:\/\/feeds\.behold\.so\/[A-Za-z0-9_-]+$/i.test(beholdUrl.trim())) {
    try {
      const bRes = await fetch(beholdUrl.trim(), { next: { revalidate: 900 } });
      if (!bRes.ok) {
        return NextResponse.json({ configured: true, unavailable: true, profile: null, posts: [] }, { headers });
      }
      const bData = await bRes.json();
      const rawPosts = Array.isArray(bData.posts)
        ? bData.posts.slice(0, MAX_POSTS)
        : Array.isArray(bData)
          ? bData.slice(0, MAX_POSTS)
          : [];

      const safePosts = rawPosts
        .map((item: Record<string, unknown>) => {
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

      const safeProfile = bData.username
        ? {
            username: String(bData.username),
            profile_picture_url: isSafeHttpsUrl(bData.profilePictureUrl) ? bData.profilePictureUrl : null,
            followers_count: Number.isFinite(Number(bData.followersCount)) ? Number(bData.followersCount) : null
          }
        : null;

      return NextResponse.json({ configured: true, unavailable: false, profile: safeProfile, posts: safePosts }, { headers });
    } catch {
      return NextResponse.json({ configured: true, unavailable: true, profile: null, posts: [] }, { headers });
    }
  }

  if (!accessToken || !userId) {
    return NextResponse.json({ configured: false, unavailable: false, profile: null, posts: [] }, { headers });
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
      fetch(profileUrl.toString(), { next: { revalidate: 900 } }),
      fetch(mediaUrl.toString(), { next: { revalidate: 900 } })
    ]);

    if (!profileRes.ok || !mediaRes.ok) {
      return NextResponse.json({ configured: true, unavailable: true, profile: null, posts: [] }, { headers });
    }

    const profileData = await profileRes.json();
    const mediaData = await mediaRes.json();

    const safeProfile = {
      username: typeof profileData.username === "string" ? profileData.username : "manobarber_oficial",
      profile_picture_url: isSafeHttpsUrl(profileData.profile_picture_url) ? profileData.profile_picture_url : null,
      followers_count: Number.isFinite(Number(profileData.followers_count)) ? Number(profileData.followers_count) : null
    };

    const rawPosts = Array.isArray(mediaData.data) ? mediaData.data.slice(0, MAX_POSTS) : [];
    const safePosts = rawPosts
      .map((item: Record<string, unknown>) => {
        const imageUrl = item.media_type === "VIDEO" ? item.thumbnail_url : item.media_url;
        if (!isSafeHttpsUrl(imageUrl) || !isSafeHttpsUrl(item.permalink)) return null;
        return {
          id: String(item.id || ""),
          media_type: String(item.media_type || "IMAGE"),
          image_url: imageUrl,
          permalink: item.permalink,
          caption: typeof item.caption === "string" ? item.caption.trim().slice(0, 120) : "",
          timestamp: typeof item.timestamp === "string" ? item.timestamp : null
        };
      })
      .filter(Boolean);

    return NextResponse.json({ configured: true, unavailable: false, profile: safeProfile, posts: safePosts }, { headers });
  } catch {
    return NextResponse.json({ configured: true, unavailable: true, profile: null, posts: [] }, { headers });
  }
}
