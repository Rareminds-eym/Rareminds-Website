/// <reference types="vite/client" />
const rawR2PublicUrl = (import.meta.env.VITE_R2_PUBLIC_URL as string | undefined)?.trim();
const R2_PUBLIC_PREFIX = rawR2PublicUrl
  ? `${rawR2PublicUrl.replace(/\/+$/, "")}/`
  : "";

const rawLocalDashboardMediaOrigin = (
  import.meta.env.VITE_LOCAL_DASHBOARD_MEDIA_ORIGIN as string | undefined
)?.trim();
const LOCAL_DASHBOARD_MEDIA_ORIGIN = rawLocalDashboardMediaOrigin
  ? rawLocalDashboardMediaOrigin.replace(/\/+$/, "")
  : "";

/**
 * In local dev (localhost / 127.0.0.1), rewrite R2 public URLs to the local
 * Dashboard Wrangler R2 media route so locally uploaded files render on the
 * Website without touching production Cloudflare R2.
 */
export function resolveGalleryMediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (typeof window === "undefined") return url;
  if (!R2_PUBLIC_PREFIX || !LOCAL_DASHBOARD_MEDIA_ORIGIN) return url;

  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

  if (isLocal && url.startsWith(R2_PUBLIC_PREFIX)) {
    const key = url.slice(R2_PUBLIC_PREFIX.length);
    return `${LOCAL_DASHBOARD_MEDIA_ORIGIN}/media/${key}`;
  }

  return url;
}
