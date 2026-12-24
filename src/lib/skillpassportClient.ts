/// <reference types="vite/client" />
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const spUrl = (import.meta.env.VITE_SKILLPASSPORT_SUPABASE_URL as string | undefined)?.trim();
const spAnonKey = (
  import.meta.env.VITE_SKILLPASSPORT_SUPABASE_ANON_KEY as string | undefined
)?.trim();
const spApiUrl = (import.meta.env.VITE_SKILLPASSPORT_API_URL as string | undefined)
  ?.trim()
  .replace(/\/+$/, '');

function createSkillPassportClient(): SupabaseClient | null {
  if (!spUrl || !spAnonKey) {
    return null;
  }
  if (!spUrl.startsWith('https://') && !spUrl.startsWith('http://')) {
    console.warn(`VITE_SKILLPASSPORT_SUPABASE_URL looks malformed: "${spUrl}"`);
    return null;
  }

  return createClient(spUrl, spAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Separate read-only Supabase client pointing at the SkillPassport database
 * for the public Learner Showcase. Null when env vars are missing so the rest
 * of /gallery remains unaffected.
 */
export const skillpassportClient = createSkillPassportClient();

export interface LearnerShowcaseCard {
  cardId: string;
  publicationId: string;
  contentType: 'project' | 'certificate';
  mediaKind: 'image' | 'video';
  mediaUrl: string | null;
  coverImage: string | null;
  year: number | null;
  learnerName: string | null;
  learnerInitials: string;
  learnerAvatar: string | null;
  organizationName: string | null;
  location: string | null;
  title: string;
  description: string;
  techStack: string[];
  demoLink: string | null;
  githubLink: string | null;
  issuer: string | null;
  category: string | null;
  level: string | null;
  credentialLink: string | null;
  issuedOn: string | null;
}

interface RawGalleryPublicationRow {
  id: string;
  content_type: 'project' | 'certificate';
  gallery_cover_image: string | null;
  gallery_images: string[] | null;
  gallery_description: string | null;
  gallery_video_url: string | null;
  gallery_approved_at: string | null;
  learnerName?: string | null;
  learnerInitials?: string | null;
  learnerAvatar?: string | null;
  organizationName?: string | null;
  location?: string | null;
  projects: {
    id: string;
    title: string;
    description: string | null;
    tech_stack: string[] | null;
    demo_link: string | null;
    github_link: string | null;
    enabled: boolean | null;
  } | null;
  certificates: {
    id: string;
    title: string;
    issuer: string | null;
    category: string | null;
    level: string | null;
    document_url: string | null;
    link: string | null;
    description: string | null;
    issued_on: string | null;
    enabled: boolean | null;
  } | null;
}

function safeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Routes internal SkillPassport gallery R2 assets through the public-gallery
 * consent-enforcing asset proxy when VITE_SKILLPASSPORT_API_URL is set.
 */
function resolvePublicGalleryMediaUrl(raw?: string | null): string | null {
  const safeUrl = safeExternalUrl(raw);
  if (!safeUrl) return null;

  if (!spApiUrl) return safeUrl;

  try {
    const parsed = new URL(safeUrl);
    const isGalleryPath =
      /^\/uploads\/[0-9a-f-]{36}\/gallery\/(?:projects|certificates)\//i.test(
        parsed.pathname,
      );

    if (isGalleryPath) {
      return `${spApiUrl}/api/public-gallery/asset?url=${encodeURIComponent(safeUrl)}`;
    }
  } catch {
    return safeUrl;
  }

  return safeUrl;
}

export async function fetchApprovedLearnerShowcase(
  limit = 40,
  signal?: AbortSignal,
): Promise<LearnerShowcaseCard[]> {
  let rows: RawGalleryPublicationRow[] | null = null;

  if (spApiUrl) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      
      // If caller provided a signal, listen for its abort and forward to our controller
      let callerAborted = false;
      let callerListener: (() => void) | null = null;
      if (signal) {
        callerListener = () => {
          callerAborted = true;
          controller.abort();
        };
        signal.addEventListener('abort', callerListener);
      }
      
      try {
        // Use AbortSignal.any to combine both timeouts and caller abort
        const combinedSignal = signal 
          ? AbortSignal.any([signal, controller.signal])
          : controller.signal;
        
        const response = await fetch(`${spApiUrl}/api/public-gallery?limit=${limit}`, {
          cache: 'no-store',
          signal: combinedSignal,
        });
        
        if (!response.ok) {
          console.warn(
            `[LearnerShowcase] Public API returned ${response.status}: ${response.statusText}, trying Supabase fallback`,
          );
        } else {
          const json = (await response.json()) as {
            success?: boolean;
            items?: RawGalleryPublicationRow[];
          };
          if (json?.success && Array.isArray(json.items)) {
            rows = json.items;
          }
        }
      } finally {
        clearTimeout(timeoutId);
        if (callerListener && signal) {
          signal.removeEventListener('abort', callerListener);
        }
      }
    } catch (err) {
      const isAborted = err instanceof Error && (err.name === 'AbortError' || err.message.includes('abort'));
      
      // If caller aborted, return empty array immediately without fallback
      if (signal?.aborted) {
        return [];
      }
      
      if (!isAborted) {
        console.warn('[LearnerShowcase] Public API fetch failed, trying Supabase fallback:', err);
      }
    }
  }

  if (rows === null && skillpassportClient) {
    const { data, error } = await skillpassportClient
      .from('gallery_publications')
      .select(
        `
      id,
      content_type,
      gallery_cover_image,
      gallery_images,
      gallery_description,
      gallery_video_url,
      gallery_approved_at,
      projects (
        id,
        title,
        description,
        tech_stack,
        demo_link,
        github_link,
        enabled
      ),
      certificates (
        id,
        title,
        issuer,
        category,
        level,
        document_url,
        link,
        description,
        issued_on,
        enabled
      )
    `,
      )
      .eq('gallery_status', 'approved')
      .eq('enable_gallery', true)
      .order('gallery_approved_at', { ascending: false, nullsFirst: false })
      .limit(limit);

    if (error) {
      console.warn('[LearnerShowcase] Failed to fetch gallery publications:', error.message);
      return [];
    }
    rows = (data ?? []) as unknown as RawGalleryPublicationRow[];
  }

  const cards: LearnerShowcaseCard[] = [];

  for (const row of rows ?? []) {
    const isProject = row.content_type === 'project';
    const project = row.projects;
    const cert = row.certificates;

    if (isProject && (!project || project.enabled === false)) continue;
    if (!isProject && (!cert || cert.enabled === false)) continue;

    const coverImage = resolvePublicGalleryMediaUrl(row.gallery_cover_image);
    const dateStr = row.gallery_approved_at || cert?.issued_on || null;
    const parsedYear = dateStr ? new Date(dateStr).getFullYear() : NaN;
    const year = Number.isFinite(parsedYear) && parsedYear > 1990 ? parsedYear : null;

    const baseInfo = {
      publicationId: row.id,
      contentType: row.content_type,
      coverImage,
      year,
      learnerName: row.learnerName?.trim() || null,
      learnerInitials: (row.learnerInitials || 'LR').slice(0, 2).toUpperCase(),
      learnerAvatar: safeExternalUrl(row.learnerAvatar),
      organizationName: row.organizationName?.trim() || null,
      location: row.location?.trim() || null,
      title:
        (isProject ? project?.title : cert?.title)?.trim() ||
        (isProject ? 'Untitled Project' : 'Untitled Certificate'),
      description:
        row.gallery_description?.trim() ||
        (isProject ? project?.description?.trim() : cert?.description?.trim()) ||
        '',
      techStack: Array.isArray(project?.tech_stack)
        ? project.tech_stack.map((t) => String(t).trim()).filter(Boolean)
        : [],
      demoLink: safeExternalUrl(project?.demo_link),
      githubLink: safeExternalUrl(project?.github_link),
      issuer: cert?.issuer?.trim() || null,
      category: cert?.category?.trim() || null,
      level: cert?.level?.trim() || null,
      credentialLink:
        resolvePublicGalleryMediaUrl(cert?.link) ||
        resolvePublicGalleryMediaUrl(cert?.document_url),
      issuedOn: cert?.issued_on || null,
    };

    // On the frontend marquee cards, show each individual uploaded screenshot,
    // certificate document image, and demo video — keep coverImage for the modal top banner
    // (only use coverImage on a card if no screenshots/videos were uploaded).
    const mediaEntries: Array<{ kind: 'image' | 'video'; url: string }> = [];
    const seen = new Set<string>();

    const pushMedia = (kind: 'image' | 'video', rawUrl?: string | null) => {
      const resolved = resolvePublicGalleryMediaUrl(rawUrl);
      if (!resolved || seen.has(resolved)) return;
      seen.add(resolved);
      mediaEntries.push({ kind, url: resolved });
    };

    if (Array.isArray(row.gallery_images)) {
      for (const imgUrl of row.gallery_images) {
        pushMedia('image', imgUrl);
      }
    }
    if (!isProject && cert?.document_url) {
      const resolvedDoc = safeExternalUrl(cert.document_url);
      if (resolvedDoc && !/\.pdf(?:$|\?)/i.test(resolvedDoc)) {
        pushMedia('image', resolvedDoc);
      }
    }
    pushMedia('video', row.gallery_video_url);

    if (mediaEntries.length === 0 && coverImage) {
      pushMedia('image', row.gallery_cover_image);
    }

    if (mediaEntries.length === 0) {
      cards.push({
        ...baseInfo,
        cardId: `${row.id}-fallback`,
        mediaKind: 'image',
        mediaUrl: null,
      });
    } else {
      mediaEntries.forEach((entry, index) => {
        cards.push({
          ...baseInfo,
          cardId: `${row.id}-${entry.kind}-${index}`,
          mediaKind: entry.kind,
          mediaUrl: entry.url,
        });
      });
    }
  }

  return cards;
}
