import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Film, Play, X } from 'lucide-react';
import {
  fetchApprovedLearnerShowcase,
  type LearnerShowcaseCard,
} from '@/lib/skillpassportClient';
import FALLBACK_IMAGE from '@/assets/RMLogo.webp';

/* -------------------------------------------------------------------------- */
/*  Tunables                                                                   */
/* -------------------------------------------------------------------------- */

const HOLD_MS = 3000; // how long each card rests in the centre
const MOVE_MS = 2000; // how long the hand-off to the next card takes
const CYCLE_MS = HOLD_MS + MOVE_MS;

// Soft colour wash behind the stage; changes with every card.
const AURA_COLORS = [
  'rgba(201,162,39,0.34)', // gold
  'rgba(14,159,154,0.22)', // teal
  'rgba(181,83,95,0.26)', // rose
  'rgba(99,102,241,0.22)', // indigo
];

type Filter = 'all' | 'project' | 'certificate';

/* -------------------------------------------------------------------------- */
/*  Small building blocks                                                      */
/* -------------------------------------------------------------------------- */

const AVATAR_TONES = [
  'border-blue-100 bg-blue-50 text-blue-700',
  'border-teal-100 bg-teal-50 text-teal-700',
  'border-amber-100 bg-amber-50 text-amber-800',
  'border-indigo-100 bg-indigo-50 text-indigo-700',
];

function getAvatarTone(seed: string): string {
  const sum = Array.from(seed || 'L').reduce(
    (acc, ch) => acc + (ch.codePointAt(0) ?? 0),
    0,
  );
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

const LearnerAvatarBadge: React.FC<{
  avatarUrl: string | null;
  initials: string;
  label: string | null;
}> = ({ avatarUrl, initials, label }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const showImg = Boolean(avatarUrl) && !imgFailed;
  const tone = getAvatarTone(label || initials);

  return (
    <span
      aria-hidden={showImg ? undefined : true}
      title={label || undefined}
      className={`pointer-events-none absolute left-4 top-4 z-10 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border text-xs font-semibold tracking-wide shadow-md ${showImg ? 'border-white/80 bg-white' : tone
        }`}
    >
      {showImg && avatarUrl ? (
        <img
          src={avatarUrl}
          alt={label ? `${label} profile` : 'Learner profile'}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
};

const ShowcaseImage: React.FC<{
  src: string | null | undefined;
  alt: string;
  className?: string;
  fit?: 'cover' | 'contain';
  onLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
  eager?: boolean;
}> = ({ src, alt, className = 'h-full w-full', fit = 'cover', onLoad, eager = false }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const effectiveSrc = !src || failed ? FALLBACK_IMAGE : src;
  const isFallback = effectiveSrc === FALLBACK_IMAGE;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      onLoad={onLoad}
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className={`${className} ${isFallback
        ? 'bg-slate-50 object-contain p-5'
        : fit === 'contain'
          ? 'object-contain'
          : 'object-cover'
        }`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/*  Detail modal                                                               */
/* -------------------------------------------------------------------------- */

export const ShowcaseDetailModal: React.FC<{
  card: LearnerShowcaseCard;
  onClose: () => void;
}> = ({ card, onClose }) => {
  const [coverFailed, setCoverFailed] = useState(false);
  const [mediaRatio, setMediaRatio] = useState<number | null>(null);

  useEffect(() => {
    setCoverFailed(false);
  }, [card.cardId, card.coverImage]);

  useEffect(() => {
    setMediaRatio(null);
  }, [card.cardId, card.mediaUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const isProject = card.contentType === 'project';
  const tags = isProject
    ? card.techStack
    : [card.issuer, card.category, card.level].filter((v): v is string => Boolean(v));
  const showTopCover = Boolean(card.coverImage) && !coverFailed;
  const exactFit =
    !(card.mediaKind === 'video' && card.mediaUrl) &&
    mediaRatio !== null &&
    mediaRatio <= 1.6;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="showcase-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-600 shadow-sm transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>

        {showTopCover && (
          <div className="mb-6 overflow-hidden rounded-xl border border-slate-200">
            <img
              src={card.coverImage!}
              alt={`${card.title} cover`}
              onError={() => setCoverFailed(true)}
              className="block h-auto w-full"
            />
          </div>
        )}

        <div className="flex flex-wrap items-stretch gap-7">
          <div className={`basis-80 grow ${exactFit ? 'self-start' : ''}`}>
            <div
              style={exactFit ? { aspectRatio: String(mediaRatio) } : undefined}
              className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-800 ${exactFit ? '' : 'aspect-video h-full'
                }`}
            >
              {card.mediaKind === 'video' && card.mediaUrl ? (
                <video
                  key={card.mediaUrl}
                  src={card.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  className="absolute inset-0 h-full w-full bg-slate-950 object-contain"
                />
              ) : (
                <>
                  {card.mediaUrl && (
                    <img
                      src={card.mediaUrl}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-75"
                    />
                  )}
                  <ShowcaseImage
                    src={card.mediaUrl}
                    alt={card.title}
                    fit="contain"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth && img.naturalHeight) {
                        setMediaRatio(img.naturalWidth / img.naturalHeight);
                      }
                    }}
                    className="absolute inset-0 h-full w-full"
                  />
                </>
              )}
            </div>
          </div>

          <div className="flex min-w-0 basis-72 grow flex-col">
            <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
              {isProject ? 'Learner Project' : 'Learner Certificate'}
            </span>

            <h3
              id="showcase-modal-title"
              className="mt-3 pr-8 font-[Georgia,Times_New_Roman,serif] text-2xl font-bold text-[#0f172a]"
            >
              {card.title}
            </h3>

            {!isProject && (card.issuer || card.issuedOn) && (
              <p className="mt-2 text-xs font-medium text-slate-500">
                {[
                  card.issuer ? `Issued by ${card.issuer}` : null,
                  card.issuedOn ? new Date(card.issuedOn).toLocaleDateString() : null,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            )}

            {tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {card.description && (
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {card.description}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  The stage: one card at a time, flowing with a 3D hand-off                  */
/* -------------------------------------------------------------------------- */

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  rgb: string;
};

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const ShowcaseStage: React.FC<{
  cards: LearnerShowcaseCard[];
  paused: boolean;
  onSelect: (card: LearnerShowcaseCard) => void;
  auraRef: React.RefObject<HTMLDivElement>;
  wordRef: React.RefObject<HTMLDivElement>;
}> = ({ cards, paused, onSelect, auraRef, wordRef }) => {
  const [active, setActive] = useState(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pausedRef = useRef(paused);
  const pointerRef = useRef({ x: 0, y: 0 });
  const visibleRef = useRef(true);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Track visibility: skip DOM/canvas work when off-screen
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const n = cards.length;
    const stage = stageRef.current;
    const fx = fxRef.current;
    const aura = auraRef.current;
    if (!n || !stage || !fx) return undefined;
    const ctx = fx.getContext('2d');
    if (!ctx) return undefined;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles: Particle[] = [];
    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    let shown = -1;
    let burstCycle = -1;
    let laidOut = false;

    const burst = (w: number, h: number) => {
      for (let i = 0; i < 80; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 7;
        particles.push({
          x: w / 2,
          y: h / 2,
          vx: Math.cos(angle) * speed * 1.4,
          vy: Math.sin(angle) * speed * 0.8,
          life: 1,
          size: 1 + Math.random() * 2.2,
          rgb: Math.random() < 0.65 ? '201,162,39' : '255,255,255',
        });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      
      // Skip all DOM and canvas work while off-screen, tab hidden or modal open.
      // The first frame always runs so the cards get their initial layout.
      if (laidOut && (!visibleRef.current || pausedRef.current || document.hidden)) {
        raf = requestAnimationFrame(frame);
        return;
      }
      laidOut = true;

      if (!pausedRef.current && !document.hidden) elapsed += dt;

      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (fx.width !== Math.round(w * dpr) || fx.height !== Math.round(h * dpr)) {
        fx.width = Math.round(w * dpr);
        fx.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const cycle = Math.floor(elapsed / CYCLE_MS);
      const r = elapsed - cycle * CYCLE_MS;
      const moving = n > 1 && r >= HOLD_MS;
      const fr = !moving ? 0 : reduce ? 1 : easeInOutCubic((r - HOLD_MS) / MOVE_MS);
      const p = n > 1 ? cycle + fr : 0;
      const pm = p % n;
      const idx = Math.round(p) % n;

      if (idx !== shown) {
        shown = idx;
        setActive(idx);
        aura?.style.setProperty('--ls-ac', AURA_COLORS[idx % AURA_COLORS.length]);
      }
      if (moving && burstCycle !== cycle && !reduce) {
        burstCycle = cycle;
        burst(w, h);
      }

      // Wordmark: always visible (same as the reference HTML).
      // It only slides slightly sideways during the hand-off.
      const swing = Math.sin(fr * Math.PI);
      wordRef.current?.style.setProperty('--ls-wx', `${-swing * 5}vw`);

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${(r / CYCLE_MS).toFixed(3)})`;
      }

      // Card size follows the stage so the whole image is always visible.
      const cw = Math.max(240, Math.min(w * 0.78, 860, h * 0.88 * 1.6));
      const ch = cw / 1.6;
      const { x: px, y: py } = pointerRef.current;

      cardRefs.current.forEach((el, i) => {
        if (!el) return;
        let d = i - pm;
        d = ((((d + n / 2) % n) + n) % n) - n / 2;
        const a = Math.abs(d);
        const focus = Math.max(0, 1 - a);
        const side = d < 0 ? -1 : 1;
        const bob = reduce ? 0 : Math.sin(elapsed / 900) * 7 * focus;
        const sway = reduce ? 0 : Math.sin(elapsed / 1300) * 1.5 * focus;
        const sweep = 0.5 - Math.max(-1, Math.min(1, d)) * 0.7;

        el.style.width = `${cw}px`;
        el.style.height = `${ch}px`;
        el.style.transform =
          `translate(-50%,-50%) translate3d(${side * a * w * 0.52}px,${bob}px,${-a * 520}px) ` +
          `rotateY(${-d * 62 + px * 7 * focus}deg) rotateX(${-py * 5 * focus + sway}deg) ` +
          `scale(${1 - a * 0.16})`;
        el.style.opacity = String(Math.max(0, Math.min(1, 1.6 - a * 1.7)));
        el.style.filter = a > 0.02 ? `blur(${(a * 7).toFixed(1)}px)` : 'none';
        el.style.zIndex = String(100 - Math.round(a * 10));
        el.style.visibility = a > 1.6 ? 'hidden' : 'visible';
        el.style.pointerEvents = a < 0.3 ? 'auto' : 'none';
        el.style.setProperty('--ls-sh', `${(((1.3 - sweep) / 1.6) * 100).toFixed(1)}%`);
        el.style.setProperty('--ls-so', Math.min(1, a * 2.5).toFixed(2));
      });

      // Light ring + gold sparks on every hand-off
      ctx.clearRect(0, 0, w, h);
      if (moving && !reduce) {
        ctx.strokeStyle = `rgba(201,162,39,${(1 - fr) * 0.6})`;
        ctx.lineWidth = 1 + (1 - fr) * 4;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, fr * w * 0.5, fr * h * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const q = particles[i];
        q.x += q.vx;
        q.y += q.vy;
        q.vx *= 0.965;
        q.vy *= 0.965;
        q.life -= 0.014;
        if (q.life <= 0) {
          particles.splice(i, 1);
        } else {
          ctx.fillStyle = `rgba(${q.rgb},${q.life * 0.9})`;
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cards, auraRef, wordRef]);

  const current = cards[Math.min(active, cards.length - 1)];
  const subline = current
    ? current.contentType === 'project'
      ? (current.techStack ?? []).slice(0, 4).join(' • ')
      : [current.issuer, current.category].filter(Boolean).join(' • ')
    : '';

  return (
    <div className="relative">
      <div
        ref={stageRef}
        role="group"
        aria-roledescription="carousel"
        aria-label="Learner projects and certificates"
        className="relative h-[clamp(200px,58vw,260px)] md:h-[clamp(300px,50vw,460px)] lg:h-[clamp(320px,64vh,680px)] select-none overflow-hidden [-webkit-mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)] [mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)]"
        style={{ perspective: '1600px' }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointerRef.current = {
            x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2)),
            y: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2)),
          };
        }}
        onPointerLeave={() => {
          pointerRef.current = { x: 0, y: 0 };
        }}
      >
        {cards.map((card, i) => (
          <div
            key={card.cardId}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            role="button"
            tabIndex={0}
            aria-label={`Open ${card.title}`}
            onClick={() => onSelect(card)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(card);
              }
            }}
            className="ls-card absolute left-1/2 top-1/2 cursor-pointer overflow-hidden rounded-2xl border border-white/80 bg-slate-900 shadow-[0_40px_80px_-30px_rgba(15,23,42,0.55)] outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {card.mediaKind === 'video' && card.mediaUrl ? (
              <video
                src={card.mediaUrl}
                muted
                playsInline
                preload="metadata"
                className="absolute inset-0 h-full w-full bg-slate-950 object-contain"
              />
            ) : (
              <>
                {card.mediaUrl && (
                  <img
                    src={card.mediaUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full scale-150 object-cover opacity-90 blur-xl saturate-150"
                  />
                )}
                <ShowcaseImage
                  src={card.mediaUrl}
                  alt={card.title}
                  fit="contain"
                  eager
                  className="absolute inset-0 h-full w-full"
                />
              </>
            )}

            <LearnerAvatarBadge
              avatarUrl={card.learnerAvatar}
              initials={card.learnerInitials}
              label={card.learnerName}
            />

            {card.mediaKind === 'video' && card.mediaUrl && (
              <>
                <span className="pointer-events-none absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/70 text-white backdrop-blur-sm">
                  <Film className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg">
                    <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />
                  </span>
                </span>
              </>
            )}

            {/* light sweep that crosses the card while it moves */}
            <span className="ls-shine pointer-events-none absolute inset-0" aria-hidden="true" />
          </div>
        ))}

        <canvas
          ref={fxRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[200] h-full w-full"
        />
      </div>

      {/* caption */}
      {current && (
        <div className="relative mt-3 md:mt-4 lg:mt-6 flex flex-col items-center px-4 text-center">
          <div key={current.cardId} className="ls-rise flex flex-col items-center">
            <h3 className="max-w-3xl font-[Georgia,Times_New_Roman,serif] text-lg font-bold leading-snug text-[#111] md:text-[22px]">
              {current.title}
            </h3>
            <p className="mt-1 text-sm text-[#6b6459]">
              {[current.learnerName, subline].filter(Boolean).join('  •  ')}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-[7px]">
            {cards.map((c, i) => (
              <i key={c.cardId} className={`ls-dot ${i === active ? 'on' : ''}`} />
            ))}
          </div>
          <Link
            to={
              current
                ? `/gallery/school-students?topic=${current.contentType === 'project' ? 'Projects' : 'Certificates'
                }&media=${current.mediaKind === 'video' ? 'video' : 'photo'}`
                : '/gallery/school-students'
            }
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#d9d1c3] bg-[rgba(255,252,247,0.85)] px-5 py-2 text-sm font-semibold text-[#1d1a16] no-underline shadow-sm backdrop-blur transition-colors hover:border-[#1d1a16] hover:bg-[#1d1a16] hover:text-white"
          >
            <span>View All</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Section                                                                    */
/* -------------------------------------------------------------------------- */

export const LearnerShowcase: React.FC = () => {
  const auraRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const [cards, setCards] = useState<LearnerShowcaseCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedCard, setSelectedCard] = useState<LearnerShowcaseCard | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    
    fetchApprovedLearnerShowcase(40, controller.signal)
      .then((data) => {
        if (!cancelled) setCards(data);
      })
      .catch(() => {
        if (!cancelled) setCards([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: cards.length,
      project: cards.filter((c) => c.contentType === 'project').length,
      certificate: cards.filter((c) => c.contentType === 'certificate').length,
    }),
    [cards],
  );

  const visibleCards = useMemo(
    () => (filter === 'all' ? cards : cards.filter((c) => c.contentType === filter)),
    [cards, filter],
  );

  if (!loading && cards.length === 0) return null;

  const tabs: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'project', label: 'Projects' },
    { id: 'certificate', label: 'Certificates' },
  ];

  return (
    <section
      aria-label="Learners Showcase"
      className="ls-section relative isolate overflow-hidden border-t border-[#d9d1c3]"
    >
      {/* colour wash that follows the current card (sits furthest back) */}
      <div
        ref={auraRef}
        aria-hidden="true"
        className="ls-aura pointer-events-none absolute inset-0 -z-10"
      />

      {/* Rareminds wordmark + dot grid, faded toward the edges */}
      <div
        aria-hidden="true"
        className="ls-bg pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div
          ref={wordRef}
          className="ls-word absolute left-1/2 top-[44%] md:top-[54%] select-none whitespace-nowrap text-[clamp(75px,16vw,200px)] md:text-[clamp(97px,19vw,280px)] font-bold leading-none tracking-[-0.04em]"
        >
          Rareminds
        </div>
      </div>

      <div className="relative mx-auto max-w-[1440px] px-5 py-10 md:px-14 md:py-12">
        <div className="mb-0 md:mb-2 lg:mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="w-full text-center font-[Georgia,Times_New_Roman,serif] text-xl font-bold text-[#111] md:w-auto md:text-left md:text-[30px]">
  Learners Showcase
</h2>

          <div
            role="group"
            aria-label="Filter showcase"
            className="inline-flex max-w-full rounded-full border border-[#d9d1c3] bg-[rgba(255,252,247,0.8)] p-1 shadow-sm backdrop-blur"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs md:px-4 md:py-2 md:text-sm font-semibold transition-colors ${filter === tab.id
                  ? 'bg-[#1d1a16] text-white'
                  : 'text-[#6b6459] hover:text-[#1d1a16]'
                  }`}
              >
                {tab.label}
                <span className="ml-1.5 opacity-70">{counts[tab.id]}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-[clamp(200px,58vw,260px)] md:h-[clamp(300px,50vw,460px)] lg:h-[clamp(320px,64vh,680px)] animate-pulse rounded-2xl bg-slate-200/60" />
        ) : visibleCards.length === 0 ? (
          <div className="h-[clamp(200px,58vw,260px)] md:h-[clamp(300px,50vw,460px)] lg:h-[clamp(320px,64vh,680px)] flex items-center justify-center rounded-2xl bg-slate-100/50">
            <p className="text-center text-slate-500 text-sm">No {filter === 'all' ? 'learner projects or certificates' : filter === 'project' ? 'projects' : 'certificates'} to display.</p>
          </div>
        ) : (
          <ShowcaseStage
            key={filter}
            cards={visibleCards}
            paused={Boolean(selectedCard)}
            onSelect={setSelectedCard}
            auraRef={auraRef}
            wordRef={wordRef}
          />
        )}
      </div>

      {/* Plain CSS for the parts Tailwind can't express (@property, keyframes, custom vars) */}
      <style>{`
        @property --ls-ac {
          syntax: '<color>';
          inherits: false;
          initial-value: rgba(201, 162, 39, 0.3);
        }
        .ls-section {
          background: radial-gradient(70% 60% at 50% 40%, rgba(201, 162, 39, 0.28), transparent), #f1ede6;
        }
        .ls-aura {
          background: radial-gradient(60% 55% at 50% 52%, var(--ls-ac), transparent);
          transition: --ls-ac 1.4s ease;
        }
        .ls-card {
          will-change: transform, opacity, filter;
        }
        .ls-shine {
          background-image: linear-gradient(115deg, transparent 38%, rgba(255,255,255,0.95) 50%, transparent 62%);
          background-size: 260% 100%;
          background-repeat: no-repeat;
          background-position: var(--ls-sh, -150%) 0;
          mix-blend-mode: overlay;
          opacity: var(--ls-so, 0);
        }
        .ls-bg {
          background-image: radial-gradient(#d9d1c3 1.3px, transparent 1.6px);
          background-size: 30px 30px;
          -webkit-mask-image: radial-gradient(70% 60% at 50% 50%, #000, transparent);
          mask-image: radial-gradient(70% 60% at 50% 50%, #000, transparent);
        }
        /* Wordmark: ALWAYS visible (opacity 1), same as the reference HTML.
           The old --ls-wo opacity variable (0.3 at rest) is what hid it. */
        .ls-word {
          color: color-mix(in srgb, #1d1a16 5%, transparent);
          -webkit-text-stroke: 2px #d9d1c3;
          margin-left: var(--ls-wx, 0);
          opacity: 1;
          transform: translate(-50%, -50%);
          animation: ls-drift 40s ease-in-out infinite alternate;
        }
        .ls-dot {
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 99px;
  background: #6b6459;
  opacity: 0.4;
  transition: width 0.4s, opacity 0.4s;
}
.ls-dot.on {
  width: 26px;
  opacity: 1;
  background: #c9a227;
}
        @keyframes ls-drift {
          from { transform: translate(-53%, -50%); }
          to   { transform: translate(-47%, -50%); }
        }
        .ls-rise {
          animation: ls-rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        @keyframes ls-rise {
          from { opacity: 0; transform: translateY(12px); filter: blur(5px); }
          to   { opacity: 1; transform: none; filter: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ls-word, .ls-rise { animation: none; }
          .ls-aura { transition: none; }
        }
      `}</style>

      {selectedCard && (
        <ShowcaseDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />
      )}
    </section>
  );
};