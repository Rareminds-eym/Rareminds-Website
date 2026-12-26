import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Image as ImageIcon, Maximize, Pause, Play, Search, X } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabaseClient";
import { resolveGalleryMediaUrl } from "@/lib/mediaUrl";
import {
  fetchApprovedLearnerShowcase,
  type LearnerShowcaseCard,
} from "@/lib/skillpassportClient";
import { SHOWCASE_FETCH_LIMIT } from "@/constants/learnerShowcase";
import { ShowcaseDetailModal } from "@/components/Gallery/ShowcaseDetailModal";
import "./galleryPage.css";

/**
 * Sector gallery page — rebuilt from the design deck:
 *
 * - Breadcrumb (Home › {Sector} › Gallery), big serif title, description.
 * - Grid of media cards with Photo/Video badges, a play affordance on
 *   videos, hover zoom and a staggered fade-up entrance.
 * - Filter bar: media-type tabs, search with suggestions, topic chips
 *   and four dropdowns (Categories / Names / Years / Locations).
 * - "Showing X of Y" + numbered pagination (Previous / page numbers / Next,
 *   centered under the grid), "No more images or videos".
 * - Lightbox with prev/next arrows, keyboard navigation and a custom
 *   video control bar for hosted videos.
 */

/* ------------------------------------------------------------------ */
/* types & constants                                                   */
/* ------------------------------------------------------------------ */

const PAGE_SIZE = 8; // the design grid shows 8 cards; "Load more" adds more
const SKELETON_KEYS = Array.from({ length: PAGE_SIZE }, (_, i) => `skeleton-${i}`);

export type SectorItem = {
  id: string;
  media_type: "photo" | "video";
  title: string;
  caption: string | null;
  alt_text: string | null;
  image_url: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  video_provider: "youtube" | "vimeo" | "hosted" | null;
  subtitles_url: string | null;
  event_year: number | null;
  category: string | null;
  organization_name: string | null;
  location: string | null;
  topics: string[];
  showcaseCard?: LearnerShowcaseCard;
};

type SectorInfo = {
  id: string;
  slug: string;
  title: string;
  group_name: string;
  description: string | null;
  parent_path: string;
  gallery_path: string;
  topic_options: string[];
};

type Props = { sector: string };

const ITEM_COLUMNS =
  "id, media_type, title, caption, alt_text, image_url, video_url, thumbnail_url, " +
  "video_provider, subtitles_url, event_year, institution_type, " +
  "organization_name, location";

const timeFormat = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
};

/** Every searchable word of one media item (title, caption, alt text,
 *  organization, location). Both the grid search and the suggestion
 *  dropdown match against this, so one search checks all photos AND
 *  videos of the sector. */
const mediaHaystack = (it: SectorItem) =>
  `${it.title} ${it.caption ?? ""} ${it.alt_text ?? ""} ${it.organization_name ?? ""} ${it.location ?? ""}`
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const hasRealMedia = (it: { image_url?: string | null; thumbnail_url?: string | null; video_url?: string | null }) => {
  const url = it.image_url || it.thumbnail_url || it.video_url;
  if (!url || typeof url !== "string") return false;
  return url.trim().length > 0;
};

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */

const SectorGallery: React.FC<Props> = ({ sector }) => {
  const [info, setInfo] = useState<SectorInfo | null>(null);
  const [sectorOptions, setSectorOptions] = useState<
    Array<Pick<SectorInfo, "slug" | "title">>
  >([]);
  const [items, setItems] = useState<SectorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedItemImages, setFailedItemImages] = useState<Record<string, boolean>>({});
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const channel = supabase
      .channel(`gallery-sector-live-${sector}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gallery_items" },
        () => setRefreshTick((t) => t + 1)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gallery_item_sectors" },
        () => setRefreshTick((t) => t + 1)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "gallery_sectors" },
        () => setRefreshTick((t) => t + 1)
      )
      .subscribe();

    const onFocus = () => setRefreshTick((t) => t + 1);
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
    };
  }, [sector]);

  const [searchParams, setSearchParams] = useSearchParams();
  /* filters */
  const initialMedia = searchParams.get("media");
  const initialTopic = searchParams.get("topic");
  const [tab, setTab] = useState<"all" | "photo" | "video">(
    initialMedia === "photo" || initialMedia === "video" ? initialMedia : "all",
  );
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(initialTopic || null);
  const [name, setName] = useState("All");
  const [year, setYear] = useState("All");
  const [location, setLocation] = useState("All");

  /* paging + lightbox */
  const [page, setPage] = useState(1); // 1-based pager, 8 cards per page
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [showcaseModalCard, setShowcaseModalCard] = useState<LearnerShowcaseCard | null>(null);

  useEffect(() => {
    let cancelled = false;
    const showcaseController = new AbortController();

    async function load() {
      // Only refetch if this is the initial load or sector changed
      const isInitialLoad = !info;
      if (!isInitialLoad) {
        // On realtime/focus ticks after initial load, skip refetch entirely
        return;
      }
      setLoading(true);
      setError(null);

      try {
        // Load active sectors for both this page and its sector navigator.
        const { data: sectorRows, error: sectorError } = await supabase
          .from("gallery_sectors")
          .select(
            "id, slug, title, group_name, description, parent_path, gallery_path, topic_options",
          )
          .eq("is_active", true)
          .order("sort_order", { ascending: true });

        if (sectorError) throw new Error(sectorError.message);
        const availableSectors = sectorRows ?? [];
        const sectorRow = availableSectors.find((row) => row.slug === sector);
        if (!sectorRow) throw new Error("Gallery not found.");

        setInfo(sectorRow as SectorInfo);
        setSectorOptions(availableSectors.map(({ slug, title }) => ({ slug, title })));

        // Placement rows join the published items.
        //    Never use select('*') on gallery_item_sectors: two columns are private.
        const itemsRes = await supabase
          .from("gallery_item_sectors")
          .select(`topics, sort_order, gallery_items(${ITEM_COLUMNS})`)
          .eq("sector_id", (sectorRow as SectorInfo).id)
          .order("sort_order", { ascending: true });

        const { data, error: itemsError } = itemsRes;

        if (itemsError) {
          console.warn("Could not load gallery items for sector:", itemsError.message);
        }

        // Load showcase cards independently (don't block core gallery)
        let showcaseCards: LearnerShowcaseCard[] = [];
        if (sector === "school-students") {
          try {
            showcaseCards = await fetchApprovedLearnerShowcase(
              SHOWCASE_FETCH_LIMIT,
              showcaseController.signal,
            );
          } catch (err) {
            console.warn("Could not load learner showcase cards:", err);
            // Silently fail; showcase is optional
          }
        }

        if (!cancelled) {
          const rows = (!itemsError ? (data ?? []) : []) as unknown as Array<{
            topics: string[];
            sort_order: number;
            gallery_items: Record<string, unknown> | null;
          }>;

          const sectorItems = rows
            .map((row) => {
              const it = (row.gallery_items ?? {}) as Record<string, unknown>;
              return {
                id: String(it.id ?? ""),
                media_type: (it.media_type as SectorItem["media_type"]) ?? "photo",
                title: String(it.title ?? ""),
                caption: (it.caption as string | null) ?? null,
                alt_text: (it.alt_text as string | null) ?? null,
                image_url: it.image_url
                  ? resolveGalleryMediaUrl(it.image_url as string)
                  : null,
                video_url: it.video_url
                  ? resolveGalleryMediaUrl(it.video_url as string)
                  : null,
                thumbnail_url: it.thumbnail_url
                  ? resolveGalleryMediaUrl(it.thumbnail_url as string)
                  : null,
                video_provider: (it.video_provider as SectorItem["video_provider"]) ?? null,
                subtitles_url: it.subtitles_url
                  ? resolveGalleryMediaUrl(it.subtitles_url as string)
                  : null,
                event_year: (it.event_year as number | null) ?? null,
                category: (it.institution_type as string | null) ?? null,
                organization_name: (it.organization_name as string | null) ?? null,
                location: (it.location as string | null) ?? null,
                topics: row.topics ?? [],
              } as SectorItem;
            })
            .filter((it) => Boolean(it.title && hasRealMedia(it)));

          const learnerItems: SectorItem[] = showcaseCards
            .filter((card) => Boolean(card.mediaUrl))
            .map((card) => {
              const isVideo = card.mediaKind === "video";
              const rawImageUrl = isVideo ? card.coverImage : card.mediaUrl;
              const resolvedImageUrl = rawImageUrl ? resolveGalleryMediaUrl(rawImageUrl) : null;
              return {
                id: `sp-${card.cardId}`,
                media_type: isVideo ? "video" : "photo",
                title: card.title,
                caption: card.description || null,
                alt_text: card.title,
                image_url: resolvedImageUrl,
                video_url: isVideo && card.mediaUrl ? resolveGalleryMediaUrl(card.mediaUrl) : null,
                thumbnail_url: resolvedImageUrl,
                video_provider: isVideo ? "hosted" : null,
                subtitles_url: null,
                event_year: card.year,
                category: card.contentType === "project" ? "Project" : "Certificate",
                organization_name: card.organizationName,
                location: card.location,
                topics: card.contentType === "project" ? ["Projects"] : ["Certificates"],
                showcaseCard: card,
              } as SectorItem;
            });

          setItems([...sectorItems, ...learnerItems]);
        }
      } catch (e) {
        console.error("Failed to load sector gallery:", e);
        if (!cancelled) {
          setInfo(null);
          setSectorOptions([]);
          setItems([]);
          setError("Content not available, please try again later.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
      showcaseController.abort();
    };
  }, [sector]);

  /* reset pagination whenever filters change */
  // biome-ignore lint/correctness/useExhaustiveDependencies: Filter changes intentionally reset the current page.
  useEffect(() => setPage(1), [tab, query, topic, name, year, location]);

  /* Reset filter UI when sector changes (Categories dropdown) */
  useEffect(() => {
    const paramMedia = searchParams.get("media");
    const paramTopic = searchParams.get("topic");
    setPage(1);
    setTopic(paramTopic || null);
    setQuery("");
    setName("All");
    setYear("All");
    setLocation("All");
    setTab(paramMedia === "photo" || paramMedia === "video" ? paramMedia : "all");
    setLightbox(null);
    setShowcaseModalCard(null);
  }, [sector, searchParams]);

  const availableItems = useMemo(
    () => items.filter((it) => !failedItemImages[it.id]),
    [items, failedItemImages],
  );

  const chips = useMemo(() => {
    const base = info?.topic_options ?? [];
    const hasCertificates = availableItems.some(
      (it) => it.showcaseCard?.contentType === "certificate",
    );
    if (hasCertificates && !base.includes("Certificates")) {
      return [...base, "Certificates"];
    }
    return base;
  }, [info?.topic_options, availableItems]);

  /* derived lists */
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    /* A live search looks at EVERY photo and video of this sector. The
       tab chips and dropdown filters only constrain the unsearched view
       so a match is never hidden by the filter the visitor had on. */
    if (q) return availableItems.filter((it) => mediaHaystack(it).includes(q));

    return availableItems.filter((it) => {
      if (tab !== "all" && it.media_type !== tab) return false;
      if (topic && !(it.topics ?? []).includes(topic)) return false;
      if (name !== "All" && it.organization_name !== name) return false;
      if (year !== "All" && String(it.event_year ?? "") !== year) return false;
      if (location !== "All" && it.location !== location) return false;
      return true;
    });
  }, [availableItems, tab, topic, query, name, year, location]);

  const counts = useMemo(
    () => ({
      all: availableItems.length,
      photo: availableItems.filter((it) => it.media_type === "photo").length,
      video: availableItems.filter((it) => it.media_type === "video").length,
    }),
    [availableItems],
  );

  /* cascading dropdown options based on active tab/topic and sibling filters */
  const options = useMemo(() => {
    const fromItems = (values: (string | null)[]) => [
      "All",
      ...new Set(values.filter((value): value is string => Boolean(value))),
    ];

    const matchesScope = (it: SectorItem) => {
      if (tab !== "all" && it.media_type !== tab) return false;
      if (topic && !(it.topics ?? []).includes(topic)) return false;
      return true;
    };

    const forNames = availableItems.filter(
      (it) =>
        matchesScope(it) &&
        (year === "All" || String(it.event_year ?? "") === year) &&
        (location === "All" || it.location === location),
    );
    const forYears = availableItems.filter(
      (it) =>
        matchesScope(it) &&
        (name === "All" || it.organization_name === name) &&
        (location === "All" || it.location === location),
    );
    const forLocations = availableItems.filter(
      (it) =>
        matchesScope(it) &&
        (name === "All" || it.organization_name === name) &&
        (year === "All" || String(it.event_year ?? "") === year),
    );

    const years = [
      "All",
      ...Array.from(
        new Set(
          forYears
            .map((it) => (it.event_year ? String(it.event_year) : null))
            .filter((v): v is string => Boolean(v)),
        ),
      ).sort((a, b) => Number(b) - Number(a)),
    ];

    return {
      names: fromItems(forNames.map((it) => it.organization_name)),
      years,
      locations: fromItems(forLocations.map((it) => it.location)),
    };
  }, [availableItems, tab, topic, name, year, location]);

  // Clear stale dropdown selections if changing tab/topic/sibling removes that option
  useEffect(() => {
    if (name !== "All" && !options.names.includes(name)) setName("All");
    if (year !== "All" && !options.years.includes(year)) setYear("All");
    if (location !== "All" && !options.locations.includes(location)) setLocation("All");
  }, [name, year, location, options]);

  const hasActiveFilters =
    tab !== "all" ||
    topic !== null ||
    query.trim().length > 0 ||
    name !== "All" ||
    year !== "All" ||
    location !== "All";

  const clearFilters = useCallback(() => {
    setTab("all");
    setTopic(null);
    setQuery("");
    setName("All");
    setYear("All");
    setLocation("All");
    setPage(1);
    if (searchParams.has("topic") || searchParams.has("media")) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  /* pager state (Previous / numbers / Next, centered under the grid) */
  const pageCount = Math.max(Math.ceil(filtered.length / PAGE_SIZE), 1);
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1);
  const pageStart = (page - 1) * PAGE_SIZE; // first card of the current page
  const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  const goToPage = (n: number) => {
    const next = Math.min(Math.max(n, 1), pageCount);
    if (next === page) return;
    setPage(next);
    /* after paging, land the viewport exactly on the filter row
       (Categories / Names / Years / Locations) with the top of the grid
       right below it. The double rAF + timeout lets React commit the new
       page before the position is measured. */
    const land = () => {
      // Keep the Previous/Next pager buttons visible in the viewport after
      // paging, so the visitor can keep stepping through pages without
      // scrolling back down to find them.
      const pager = document.querySelector<HTMLElement>("[data-gallery-pager]");
      if (pager) {
        pager.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }
      const bar = document.querySelector<HTMLElement>("[data-gallery-filter-bar]");
      if (!bar) return;
      const top = bar.getBoundingClientRect().top + window.scrollY - 6;
      window.scrollTo({ top: Math.max(top, 0), behavior: "smooth" });
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(land);
    });
    window.setTimeout(land, 120);
  };

  /* lightbox keyboard shortcuts + scroll lock */
  // Build a list of items suitable for lightbox (exclude learner showcase cards)
  const lightboxItems = useMemo(
    () => filtered.filter((it) => !it.showcaseCard),
    [filtered],
  );

  const move = useCallback(
    (step: number) => {
      setLightbox((i) => {
        if (i === null) return null;
        // Find the current item in lightboxItems
        const currentItem = filtered[i];
        if (!currentItem || currentItem.showcaseCard) return null; // Invalid state
        
        const currentIndex = lightboxItems.indexOf(currentItem);
        if (currentIndex === -1) return null;
        
        // Navigate within lightboxItems only
        const nextIndex = (currentIndex + step + lightboxItems.length) % Math.max(lightboxItems.length, 1);
        const nextItem = lightboxItems[nextIndex];
        return filtered.indexOf(nextItem);
      });
    },
    [filtered, lightboxItems],
  );

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, move]);

  const sectorTitle = info?.title ?? sector;

  if (error && !loading) {
    return (
      <p className="max-w-gallery-desc py-16 text-center text-gallery-md leading-normal text-gray-600">
        {error}
      </p>
    );
  }

  return (
    <section className="mx-auto max-w-showcase-container px-5 pb-10 pt-2 text-showcase-ink md:px-14 md:pb-16 md:pt-5">
      {loading ? (
        /* skeleton while the query runs */
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-7 gallery-desktop:grid-cols-4" aria-busy="true">
          {skeletonGrid()}
        </div>
      ) : (
        <>
          {/* breadcrumb */}
          <nav className="flex flex-wrap items-center gap-2 py-4 pb-2.5 text-showcase-chip text-gray-500 md:pt-gallery-6.5" aria-label="Breadcrumb">
            <a className="text-gray-800 no-underline hover:underline" href="/">Home</a>
            <span className="text-gray-400">›</span>
            <span>{sectorTitle}</span>
            <span className="text-gray-400">›</span>
            <span className="text-gray-500">Gallery</span>
          </nav>

          {/* title + description */}
          <h1 className="my-1.5 mb-showcase-chip-gap text-showcase-title font-bold leading-gallery-hero text-gallery-ink-deep md:text-gallery-hero">{sectorTitle}</h1>
          {info?.description ? <p className="max-w-gallery-desc text-gallery-md leading-normal text-gray-600">{info.description}</p> : null}

          {/* gallery heading */}
          <div className="mb-gallery-tab-x mt-gallery-8.5 flex items-baseline justify-between">
            <h2 className="text-gallery-section font-bold text-gallery-ink-deep">
              Gallery
            </h2>
            <span className="text-showcase-chip text-gray-600">{items.length} items</span>
          </div>

          {/* filter bar */}
          <FilterBar
            tab={tab}
            setTab={setTab}
            query={query}
            setQuery={setQuery}
            topic={topic}
            setTopic={setTopic}
            name={name}
            setName={setName}
            year={year}
            setYear={setYear}
            location={location}
            setLocation={setLocation}
            counts={counts}
            options={options}
            chips={chips}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={clearFilters}
            items={availableItems}
            sectorLabel={info?.title ?? sector}
            sectorOptions={sectorOptions}
          />

          {/* grid of media cards (current page only) */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-7 gallery-desktop:grid-cols-4">
            {filtered.length === 0 ? (
              <p
                className="col-span-full py-10 text-center text-showcase-chip text-gray-600"
                role="status"
              >
                {query.trim()
                  ? `No photos or videos match “${query.trim()}” in this sector`
                  : "No photos or videos match your selected filters."}
              </p>
            ) : (
              pageItems.map((it, i) => (
                <motion.article
                  key={it.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{
                    duration: 0.5,
                    delay: i * 0.07,
                    ease: "easeOut",
                  }}
                >
                  <button
                    type="button"
                    className="group relative block aspect-gallery-card w-full cursor-pointer overflow-hidden rounded-gallery-card border-0 bg-gray-200 p-0 text-left"
                    onClick={() => {
                      if (it.showcaseCard) {
                        setShowcaseModalCard(it.showcaseCard);
                      } else {
                        setLightbox(pageStart + i);
                      }
                    }}
                    aria-label={`Open ${it.title}`}
                  >
                    {it.media_type === "video" && !it.thumbnail_url && !it.image_url && it.video_url ? (
                      <video
                        className="absolute inset-0 h-full w-full bg-slate-950 object-cover transition-transform duration-500 group-hover:scale-showcase-hover"
                        src={it.video_url}
                        muted
                        playsInline
                        preload="metadata"
                      />
                    ) : (
                      <img
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-showcase-hover"
                        src={it.thumbnail_url ?? it.image_url ?? ""}
                        alt={it.alt_text ?? it.title}
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (!img.dataset.fallback && it.image_url && it.image_url !== img.src) {
                            img.dataset.fallback = "1";
                            img.src = it.image_url;
                          } else {
                            img.classList.add("invisible");
                            setFailedItemImages((prev) => ({ ...prev, [it.id]: true }));
                          }
                        }}
                      />
                    )}
                    <span className="absolute left-showcase-chip-gap top-showcase-chip-gap z-gallery-overlay rounded-full bg-gallery-badge-bg px-3 py-gallery-badge-y text-gallery-2xs leading-gallery-badge tracking-gallery-badge text-white">
                      {it.media_type === "video" ? "Video" : "Photo"}
                    </span>
                    {it.media_type === "video" ? (
                      <span className="absolute left-1/2 top-1/2 z-gallery-overlay flex h-gallery-11.5 w-gallery-11.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gallery-play-bg text-showcase-ink transition-gallery-play duration-300 group-hover:scale-gallery-play-hover group-hover:bg-white">
                        <Play size={18} className="ml-0.5" />
                      </span>
                    ) : null}
                    {(it.organization_name || it.location || it.event_year) ? (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-gallery-overlay bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pb-2.5 pt-8 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                        {it.organization_name ? (
                          <p className="truncate text-gallery-card-sm font-medium leading-tight text-white">
                            {it.organization_name}
                          </p>
                        ) : null}
                        {(it.location || it.event_year) ? (
                          <p className="mt-0.5 truncate text-gallery-card-xs leading-tight text-gray-200">
                            {[it.location, it.event_year].filter(Boolean).join(" • ")}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </button>
                  <h3 className="mt-showcase-chip-gap text-gallery-card-title font-medium leading-tight-plus text-gray-900">
                    {it.title}
                  </h3>
                  {(it.organization_name || it.location || it.event_year) ? (
                    <p className="mt-0.5 truncate text-xs leading-tight-plus text-gray-500 md:hidden">
                      {[it.organization_name, it.location, it.event_year].filter(Boolean).join(" • ")}
                    </p>
                  ) : null}
                </motion.article>
              ))
            )}
          </div>

          {/* pager (Previous / numbers / Next, centered under the grid) */}
          {filtered.length > 0 ? (
            <nav
              className="mt-7 flex flex-wrap items-center justify-center gap-showcase-chip-x"
              data-gallery-pager
              aria-label="Gallery pages"
            >
              <button
                type="button"
                className="inline-flex h-11 min-w-28 cursor-pointer items-center justify-center gap-2 rounded-gallery-control border border-gray-200 bg-white px-5 text-gallery-md font-medium leading-none text-gray-900 shadow-gallery-btn transition-gallery-pager duration-200 enabled:hover:border-showcase-gold-border enabled:hover:bg-gallery-gold-tint enabled:hover:shadow-gallery-btn-hover enabled:active:translate-y-px disabled:cursor-default disabled:bg-gray-50 disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-showcase-gold-border"
                disabled={page === 1}
                onClick={() => goToPage(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </button>

              {pages.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`inline-flex h-11 min-w-gallery-page-btn cursor-pointer items-center justify-center rounded-gallery-control border border-gray-200 bg-white px-3 text-gallery-md text-gray-800 shadow-gallery-btn transition-gallery-page duration-200 hover:border-showcase-gold-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-showcase-gold-border${n === page ? " min-w-9 cursor-default border-0 bg-transparent px-1 font-medium text-gray-700 shadow-none" : ""}`}
                  aria-current={n === page ? "page" : undefined}
                  aria-label={n === page ? `Page ${n}, current page` : `Go to page ${n}`}
                  onClick={() => goToPage(n)}
                >
                  {n}
                </button>
              ))}

              <button
                type="button"
                className="inline-flex h-11 min-w-28 cursor-pointer items-center justify-center gap-2 rounded-gallery-control border border-gray-200 bg-white px-5 text-gallery-md font-medium leading-none text-gray-900 shadow-gallery-btn transition-gallery-pager duration-200 enabled:hover:border-showcase-gold-border enabled:hover:bg-gallery-gold-tint enabled:hover:shadow-gallery-btn-hover enabled:active:translate-y-px disabled:cursor-default disabled:bg-gray-50 disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-showcase-gold-border"
                disabled={page === pageCount}
                onClick={() => goToPage(page + 1)}
                aria-label="Next page"
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </nav>
          ) : null}

          {/* back CTA — returns to the rotating six-sector hub */}
          <BackCta />
        </>
      )}

      {/* lightbox (existing Rareminds items) */}
      {lightbox !== null && filtered[lightbox] ? (
        <Lightbox
          item={filtered[lightbox]}
          index={lightbox}
          total={filtered.length}
          sectorLabel={sectorTitle}
          onClose={() => setLightbox(null)}
          onPrev={() => move(-1)}
          onNext={() => move(1)}
        />
      ) : null}

      {/* white Learner Showcase detail modal (SkillPassport items) */}
      {showcaseModalCard ? (
        <ShowcaseDetailModal
          card={showcaseModalCard}
          onClose={() => setShowcaseModalCard(null)}
        />
      ) : null}
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* skeleton grid                                                       */
/* ------------------------------------------------------------------ */

function skeletonGrid() {
  return SKELETON_KEYS.map((key, i) => (
    <div key={key}>
      <div className="aspect-gallery-card animate-gallery-pulse rounded-gallery-card bg-gray-200" style={{ animationDelay: `${i * 0.09}s` }} />
      <div className="mt-showcase-chip-gap h-3 w-gallery-skel-title animate-gallery-pulse rounded-md bg-gray-200" style={{ animationDelay: `${i * 0.09}s` }} />
    </div>
  ));
}

/* ------------------------------------------------------------------ */
/* filter bar                                                          */
/* ------------------------------------------------------------------ */

type FilterValues = {
  tab: "all" | "photo" | "video";
  query: string;
  topic: string | null;
  name: string;
  year: string;
  location: string;
};

type FilterBarProps = {
  tab: FilterValues["tab"];
  setTab: (t: FilterValues["tab"]) => void;
  query: FilterValues["query"];
  setQuery: (q: FilterValues["query"]) => void;
  topic: FilterValues["topic"];
  setTopic: (t: FilterValues["topic"]) => void;
  name: FilterValues["name"];
  setName: (v: FilterValues["name"]) => void;
  year: FilterValues["year"];
  setYear: (v: FilterValues["year"]) => void;
  location: FilterValues["location"];
  setLocation: (v: FilterValues["location"]) => void;
  counts: { all: number; photo: number; video: number };
  options: { names: string[]; years: string[]; locations: string[] };
  chips: string[];
  /** Every photo and video of the sector — the suggestion dropdown
   *  searches across this whole collection, not just the filtered set. */
  items: SectorItem[];
  /** Display label of the sector this gallery belongs to (shown as the
   *  Categories dropdown value). */
  sectorLabel: string;
  sectorOptions: Array<Pick<SectorInfo, "slug" | "title">>;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
};

const FilterBar: React.FC<FilterBarProps> = (p) => {
  const [draft, setDraft] = useState(p.query);
  const [suggestOn, setSuggestOn] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => setDraft(p.query), [p.query]);

  /* click-outside closes the suggestions panel */
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSuggestOn(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const submit = (q: string) => {
    const text = q.trim();
    p.setQuery(text);
    if (text) {
      /* searching looks through the sector's TOTAL media, so drop the
         active tab / dropdown filters that could hide a match */
      p.setTab("all");
      p.setTopic(null);
      p.setName("All");
      p.setYear("All");
      p.setLocation("All");
    }
    setSuggestOn(false);
  };

  const q = draft.trim().toLowerCase();
  /* suggestions always cover the whole sector: photos and videos alike */
  const suggestions = p.items
    .filter((it) => !q || mediaHaystack(it).includes(q))
    .slice(0, 8);

  const tabs: Array<{ key: FilterValues["tab"]; label: string }> = [
    { key: "all", label: `All ${p.counts.all}` },
    { key: "photo", label: `Photos ${p.counts.photo}` },
    { key: "video", label: `Videos ${p.counts.video}` },
  ];

  return (
    <div className="flex flex-col gap-4" data-gallery-filter-bar>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap gap-showcase-chip-gap" role="tablist" aria-label="Media type">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={p.tab === t.key}
              className={`cursor-pointer whitespace-nowrap rounded-full border border-gray-200 bg-white px-gallery-tab-x py-gallery-tab-y text-showcase-chip text-gray-800 transition-gallery-tab duration-200${p.tab === t.key ? " border-showcase-gold-active bg-showcase-gold-active font-semibold text-showcase-ink shadow-gallery-tab-active" : " hover:border-showcase-gold-border"}`}
              onClick={() => p.setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full gallery-search:w-gallery-search gallery-search:max-w-full" ref={searchRef}>
          <input
            type="text"
            className="w-full rounded-gallery-control border border-gray-200 bg-white py-gallery-control-y pl-4 pr-16 text-showcase-chip text-showcase-ink outline-none transition-gallery-page duration-200 placeholder:text-gray-400 focus:border-showcase-gold-border focus:shadow-gallery-input-focus"
            value={draft}
            placeholder="Search title or caption"
            aria-label="Search title or caption"
            onFocus={() => setSuggestOn(true)}
            onChange={(e) => {
              setDraft(e.target.value);
              setSuggestOn(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit(draft);
              if (e.key === "Escape") setSuggestOn(false);
            }}
          />
          {draft ? (
            <button
              type="button"
              className="absolute right-9 top-1/2 flex -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-1.5 text-gray-500 hover:text-showcase-ink"
              aria-label="Clear search"
              onClick={() => {
                setDraft("");
                submit("");
              }}
            >
              <X size={15} />
            </button>
          ) : null}
          <button
            type="button"
            className="absolute right-1 top-1/2 flex h-gallery-7.5 w-gallery-7.5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border-0 bg-showcase-gold-active text-showcase-ink hover:bg-showcase-gold-border"
            aria-label="Search"
            onClick={() => submit(draft)}
          >
            <Search size={15} />
          </button>

          {suggestOn ? (
            <div className="absolute left-0 top-gallery-dropdown-top z-30 w-full min-w-gallery-suggest rounded-xl border border-gray-200 bg-white p-1.5 shadow-gallery-popover" role="listbox" aria-label="Search suggestions">
              {suggestions.length > 0 ? (
                <>
                  <div className="px-showcase-chip-gap py-1.5 text-gallery-group-label font-semibold uppercase tracking-gallery-group text-gray-400">
                    {q ? "Media titles in this sector" : "All photos & videos in this sector"}
                  </div>
                  {suggestions.map((it, i) => (
                    <div
                      key={it.id}
                      role="option"
                      aria-selected={i === 0}
                      tabIndex={0}
                      className={`flex cursor-pointer items-center justify-between gap-showcase-chip-gap rounded-lg px-showcase-chip-gap py-2 hover:bg-gray-100${i === 0 ? " bg-gray-100" : ""}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => submit(it.title)}
                      onKeyDown={(e) => e.key === "Enter" && submit(it.title)}
                    >
                      <span className="overflow-hidden text-ellipsis whitespace-nowrap text-showcase-chip text-showcase-ink">{it.title}</span>
                      <span className="shrink-0 text-xs text-gray-500">
                        {it.media_type === "photo" ? "Photo" : "Video"}
                      </span>
                    </div>
                  ))}
                </>
              ) : (
                <div className="px-showcase-chip-gap py-1.5 text-gallery-group-label font-semibold uppercase tracking-gallery-group text-gray-400">
                  No photos or videos match “{draft.trim()}” in this sector
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* topic chips + clear filters */}
      {p.chips.length > 0 || p.hasActiveFilters ? (
        <div className="flex flex-wrap items-center gap-showcase-chip-gap">
          {p.chips.map((c) => (
            <button
              key={c}
              type="button"
              className={`cursor-pointer rounded-full border border-gray-200 bg-white px-gallery-chip-x py-showcase-chip-y text-showcase-chip text-gray-700 transition-gallery-chip duration-200${p.topic === c ? " border-showcase-gold-active bg-showcase-gold-active font-semibold text-showcase-ink" : " hover:border-showcase-gold-border hover:bg-gallery-gold-tint"}`}
              aria-pressed={p.topic === c}
              onClick={() => p.setTopic(p.topic === c ? null : c)}
            >
              {c}
            </button>
          ))}
          {p.hasActiveFilters ? (
            <button
              type="button"
              onClick={p.onClearFilters}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-showcase-gold-border bg-showcase-gold-soft px-showcase-chip-x py-showcase-chip-y text-showcase-chip font-medium text-showcase-ink transition-colors hover:bg-showcase-gold-active"
            >
              <X size={14} aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mb-gallery-control-y flex flex-wrap gap-x-5 gap-y-showcase-chip-x">
        <SectorNavDrop
          value={p.sectorLabel}
          options={p.sectorOptions}
          z={4}
        />
        <Drop label="Name/Organization" value={p.name} options={p.options.names} onChange={p.setName} z={3} />
        <Drop label="Years" value={p.year} options={p.options.years} onChange={p.setYear} z={2} />
        <Drop
          label="Locations"
          value={p.location}
          options={p.options.locations}
          onChange={p.setLocation}
          z={1}
        />
      </div>
    </div>
  );
};

/** Categories dropdown — shown on every sector gallery path. Lists all
 *  six sector galleries and navigates to a /gallery/<slug> path on
 *  selection. The value shows the sector whose gallery is currently open,
 *  ticked in the menu. */
const SectorNavDrop: React.FC<{
  value: string;
  options: Array<Pick<SectorInfo, "slug" | "title">>;
  z: number;
}> = ({ value, options, z }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="relative flex min-w-40 flex-gallery-drop flex-col gap-1.5" ref={ref} style={{ zIndex: open ? 20 : z }}>
      <span className="text-xs text-gray-500">Categories</span>
      <button
        type="button"
        className={`inline-flex cursor-pointer items-center justify-between gap-showcase-chip-gap rounded-gallery-control border bg-white px-showcase-chip-x py-showcase-chip-gap text-left text-showcase-chip text-gray-500 transition-gallery-drop duration-200${open ? " border-showcase-gold-border shadow-gallery-drop-focus hover:border-showcase-gold-border" : " border-gray-200 hover:border-gray-300"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="font-semibold text-showcase-ink">{value}</span>
        {open ? <ChevronUp size={15} className="shrink-0 text-gray-500" /> : <ChevronDown size={15} className="shrink-0 text-gray-500" />}
      </button>

      {open ? (
        <div
          className="absolute left-0 top-gallery-dropdown-top flex max-h-gallery-dropdown min-w-full flex-col gap-0.5 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-gallery-popover"
          role="listbox"
          aria-label="Categories"
        >
          {options.map((o) => {
            const selected = o.title === value;
            return (
              <button
                key={o.slug}
                type="button"
                role="option"
                aria-selected={selected}
                className={`flex cursor-pointer items-center justify-between gap-showcase-chip-gap whitespace-nowrap rounded-lg border-0 bg-transparent px-showcase-chip-gap py-2 text-left text-showcase-chip text-gray-700${selected ? " bg-showcase-gold-active font-semibold text-showcase-ink hover:bg-showcase-gold-active" : " hover:bg-gray-100"}`}
                onClick={() => {
                  setOpen(false);
                  navigate(`/gallery/${o.slug}`);
                }}
              >
                <span>{o.title}</span>
                {selected ? <Check size={15} className="shrink-0 text-gray-500" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

const Drop: React.FC<{
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  z: number;
}> = ({ label, value, options, onChange, z }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const hasValue = value !== "All";

  return (
    <div className="relative flex min-w-40 flex-gallery-drop flex-col gap-1.5" ref={ref} style={{ zIndex: open ? 20 : z }}>
      <span className="text-xs text-gray-500">{label}</span>
      <button
        type="button"
        className={`inline-flex cursor-pointer items-center justify-between gap-showcase-chip-gap rounded-gallery-control border px-showcase-chip-x py-showcase-chip-gap text-left text-showcase-chip transition-gallery-drop duration-200${hasValue ? " border-showcase-gold-border bg-showcase-gold-soft text-showcase-ink hover:border-showcase-gold-border" : open ? " border-showcase-gold-border bg-white text-gray-500 shadow-gallery-drop-focus hover:border-showcase-gold-border" : " border-gray-200 bg-white text-gray-500 hover:border-gray-300"}${open && hasValue ? " shadow-gallery-drop-focus" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={hasValue ? "font-semibold text-showcase-ink" : ""}>{value}</span>
        {open ? <ChevronUp size={15} className="shrink-0 text-gray-500" /> : <ChevronDown size={15} className="shrink-0 text-gray-500" />}
      </button>

      {open ? (
        <div className="absolute left-0 top-gallery-dropdown-top flex max-h-gallery-dropdown min-w-full flex-col gap-0.5 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-gallery-popover" role="listbox" aria-label={label}>
          {options.map((o) => {
            const selected = o === value;
            return (
              <button
                key={o}
                type="button"
                role="option"
                aria-selected={selected}
                className={`flex cursor-pointer items-center justify-between gap-showcase-chip-gap whitespace-nowrap rounded-lg border-0 bg-transparent px-showcase-chip-gap py-2 text-left text-showcase-chip text-gray-700${selected ? " bg-showcase-gold-active font-semibold text-showcase-ink hover:bg-showcase-gold-active" : " hover:bg-gray-100"}`}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                }}
              >
                <span>{o}</span>
                {selected ? <Check size={15} className="shrink-0 text-gray-500" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* back CTA                                                            */
/* ------------------------------------------------------------------ */

const BackCta: React.FC = () => (
  <div className="mt-14 flex flex-wrap items-center justify-between gap-5 pt-showcase-chip-gap pb-1 md:mt-gallery-back-mt">
    <h2 className="text-showcase-caption font-bold text-gallery-ink-deep md:text-showcase-title">Back to the sectors</h2>
    <Link to="/gallery" className="rounded-lg bg-showcase-gold-active px-gallery-tab-x py-gallery-control-y text-showcase-chip text-showcase-ink no-underline transition-colors duration-200 hover:bg-showcase-gold-border">
      Back to sectors
    </Link>
  </div>
);

/* ------------------------------------------------------------------ */
/* lightbox                                                            */
/* ------------------------------------------------------------------ */

const getEmbedVideoUrl = (
  provider: SectorItem["video_provider"],
  rawUrl: string | null,
): string | null => {
  if (!rawUrl || !provider || provider === "hosted") return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (provider === "youtube") {
      let id: string | null = null;
      if (host === "youtu.be") {
        id = parsed.pathname.split("/").filter(Boolean)[0] ?? null;
      } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
        if (parsed.pathname === "/watch") {
          id = parsed.searchParams.get("v");
        } else {
          const parts = parsed.pathname.split("/").filter(Boolean);
          if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") {
            id = parts[1] ?? null;
          }
        }
      }
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return `https://www.youtube.com/embed/${id}?rel=0`;
      }
      return null;
    }

    if (provider === "vimeo") {
      if (host === "vimeo.com" || host === "player.vimeo.com") {
        const parts = parsed.pathname.split("/").filter(Boolean);
        const id = host === "player.vimeo.com" && parts[0] === "video" ? parts[1] : parts[0];
        if (id && /^\d+$/.test(id)) {
          return `https://player.vimeo.com/video/${id}`;
        }
      }
      return null;
    }
  } catch {
    return null;
  }
  return null;
};

const Lightbox: React.FC<{
  item: SectorItem;
  index: number;
  total: number;
  sectorLabel: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}> = ({ item, index, total, sectorLabel, onClose, onPrev, onNext }) => {
  const [imgBroken, setImgBroken] = useState(false);
  useEffect(() => {
    setImgBroken(false);
  }, [item.id]);

  const isVideoItem = item.media_type === "video";
  const isHostedVideo =
    isVideoItem &&
    item.video_provider === "hosted" &&
    !!item.video_url;
  const embedUrl = isVideoItem
    ? getEmbedVideoUrl(item.video_provider, item.video_url)
    : null;

  return (
    <motion.div
      className="fixed inset-0 z-gallery-lightbox flex flex-col overflow-hidden bg-gallery-lightbox-bg"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      {/* top bar */}
      <div className="flex items-center gap-3 px-4 pb-1 pt-showcase-chip-x text-white md:px-gallery-5.5 md:pb-1.5 md:pt-gallery-tab-x">
        <span className="shrink-0 rounded-full bg-gallery-glass-14 px-3 py-gallery-badge-y text-gallery-2xs tracking-gallery-badge text-gray-100">{isVideoItem ? "Video" : "Photo"}</span>
        <span className="overflow-hidden text-ellipsis whitespace-nowrap text-gallery-md font-medium">{item.title}</span>
        <span className="ml-auto hidden text-showcase-chip text-gray-200 sm:inline">
          {index + 1} / {total}
        </span>
        <button type="button" className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-gallery-glass-16 bg-gallery-glass-6 text-white transition-colors duration-200 hover:bg-gallery-glass-16" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      {/* media */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {isHostedVideo ? (
          <VideoPlayer
            src={item.video_url!}
            poster={item.thumbnail_url ?? undefined}
            subtitles={item.subtitles_url}
          />
        ) : embedUrl ? (
          <div className="relative h-auto max-h-full w-full max-w-gallery-lightbox aspect-video overflow-hidden rounded-gallery-card bg-showcase-ink">
            <iframe
              className="h-full w-full border-0"
              src={embedUrl}
              title={item.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        ) : isVideoItem ? (
          <div className="relative flex h-full w-full items-center justify-center">
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gallery-status-bg px-4 py-2 text-showcase-chip text-gray-200">
              Video unavailable
            </div>
          </div>
        ) : (
          <div className="relative flex h-full w-full items-center justify-center">
            <img
              className="block h-full w-full object-contain"
              src={item.image_url ?? item.thumbnail_url ?? ""}
              alt={item.alt_text ?? item.title}
              loading="lazy"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallback && item.thumbnail_url && item.thumbnail_url !== img.src) {
                  img.dataset.fallback = "1";
                  img.src = item.thumbnail_url;
                } else img.classList.add("invisible");
              }}
            />
          </div>
        )}

        {/* prev / next */}
        <button type="button" className="absolute bottom-showcase-chip-x left-4 z-10 flex h-gallery-10.5 w-gallery-10.5 -translate-y-0 cursor-pointer items-center justify-center rounded-full border border-gallery-glass-14 bg-gallery-glass-8 text-gray-100 transition-colors duration-200 hover:bg-gallery-glass-20 md:bottom-auto md:left-gallery-nav-offset md:top-1/2 md:-translate-y-1/2" onClick={onPrev} aria-label="Previous">
          <ChevronDown size={20} className="rotate-90" />
        </button>
        <button type="button" className="absolute bottom-showcase-chip-x right-4 z-10 flex h-gallery-10.5 w-gallery-10.5 -translate-y-0 cursor-pointer items-center justify-center rounded-full border border-gallery-glass-14 bg-gallery-glass-8 text-gray-100 transition-colors duration-200 hover:bg-gallery-glass-20 md:bottom-auto md:right-gallery-nav-offset md:top-1/2 md:-translate-y-1/2" onClick={onNext} aria-label="Next">
          <ChevronDown size={20} className="-rotate-90" />
        </button>

        {/* mobile counter */}
        <span className="absolute bottom-gallery-6.5 left-1/2 -translate-x-1/2 text-showcase-chip text-gray-200 md:hidden">
          {index + 1} / {total}
        </span>
      </div>

      {/* meta */}
      <div className="px-gallery-5.5 pb-gallery-lightbox-pb pt-3 text-white md:pb-gallery-6.5">
        <p className="text-base leading-gallery-caption">{item.title}</p>
        <p className="mt-1 text-showcase-chip text-gray-400">
          {sectorLabel} · {isVideoItem ? "Video" : "Photo"}
          <span className="sm:hidden"> · {index + 1} of {total}</span>
        </p>
      </div>
    </motion.div>
  );
};

/* ------------------------------------------------------------------ */
/* custom hosted video player (play / progress / time / fullscreen)     */
/* ------------------------------------------------------------------ */

const VideoPlayer: React.FC<{
  src: string;
  poster?: string;
  subtitles?: string | null;
}> = ({ src, poster, subtitles }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onTime = () => setCurrent(v.currentTime);
    const onEnd = () => setPlaying(false);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("ended", onEnd);
    v.addEventListener("error", () => setBroken(true));
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("ended", onEnd);
    };
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = ref.current;
    const track = e.currentTarget;
    if (!v?.duration) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    v.currentTime = ratio * v.duration;
    setCurrent(v.currentTime);
  };

  const full = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrap.requestFullscreen();
  };

  if (broken) {
    // graceful fallback: the thumbnail with a small note
    return (
      <div className="relative h-auto max-h-full w-full max-w-gallery-lightbox aspect-video overflow-hidden rounded-gallery-card bg-showcase-ink">
        {poster ? <img className="block h-full w-full object-contain" src={poster} alt="" loading="lazy" /> : null}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gallery-status-bg px-4 py-2 text-showcase-chip text-gray-200">Video unavailable</div>
      </div>
    );
  }

  const total = ref.current?.duration || 0;

  return (
    <div className="relative h-auto max-h-full w-full max-w-gallery-lightbox aspect-video overflow-hidden rounded-gallery-card bg-showcase-ink" ref={wrapRef}>
      {/* biome-ignore lint/a11y/useMediaCaption: The current gallery schema only supplies optional subtitle URLs, not caption tracks. */}
      <video
        className="block h-full w-full cursor-pointer object-contain"
        ref={ref}
        src={src}
        poster={poster ?? undefined}
        preload="metadata"
        onClick={toggle}
        onEnded={() => setPlaying(false)}
      >
        {/* Subtitle tracks are supplied by content authors when available. */}
        {subtitles ? <track kind="subtitles" src={subtitles} /> : null}
      </video>

      {!playing ? (
        <button
          type="button"
          onClick={toggle}
          aria-label="Play video"
          className="absolute left-1/2 top-1/2 z-10 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-white transition duration-200 hover:scale-110"
        >
          <Play
            size={48}
            className="ml-1 fill-white text-white drop-shadow-gallery-play"
          />
        </button>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 flex items-center gap-showcase-chip-x bg-gallery-controls px-4 py-showcase-chip-gap text-white">
        <button type="button" className="flex cursor-pointer border-0 bg-transparent p-1 text-white" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <div
          className="relative h-1 flex-1 cursor-pointer rounded-full bg-gallery-glass-28"
          onClick={seek}
          onKeyDown={(event) => {
            const video = ref.current;
            if (!video?.duration) return;
            if (event.key === "ArrowLeft") video.currentTime = Math.max(0, video.currentTime - 5);
            else if (event.key === "ArrowRight") video.currentTime = Math.min(video.duration, video.currentTime + 5);
            else if (event.key === "Home") video.currentTime = 0;
            else if (event.key === "End") video.currentTime = video.duration;
            else return;
            setCurrent(video.currentTime);
          }}
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={current}
          aria-valuetext={`${timeFormat(current)} of ${timeFormat(total)}`}
        >
          {total > 0 ? (
            <span className="absolute inset-y-0 left-0 rounded-full bg-showcase-gold-active" style={{ width: `${(current / total) * 100}%` }} />
          ) : null}
        </div>
        <span className="whitespace-nowrap text-xs text-gray-100">
          {timeFormat(current)} / {total > 0 ? timeFormat(total) : "0:00"}
        </span>
        <button type="button" className="flex cursor-pointer border-0 bg-transparent p-1 text-white" onClick={full} aria-label="Fullscreen">
          <Maximize size={16} />
        </button>
      </div>
    </div>
  );
};

export default SectorGallery;
