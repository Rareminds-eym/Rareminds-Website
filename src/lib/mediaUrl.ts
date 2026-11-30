const R2_PUBLIC_PREFIX = "https://media.rareminds.in/";
const LOCAL_DASHBOARD_MEDIA_ORIGIN = "http://127.0.0.1:8788";

/**
 * In local dev (localhost / 127.0.0.1), rewrite R2 public URLs to the local
 * Dashboard Wrangler R2 media route so locally uploaded files render on the
 * Website without touching production Cloudflare R2.
 */
export function resolveGalleryMediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (typeof window === "undefined") return url;

  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  if (isLocal && url.startsWith(R2_PUBLIC_PREFIX)) {
    const key = url.slice(R2_PUBLIC_PREFIX.length);
    return `${LOCAL_DASHBOARD_MEDIA_ORIGIN}/media/${key}`;
  }

  return url;
}
