
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { LearnerShowcaseCard } from '@/lib/skillpassportClient';
import {
  SHOWCASE_AURA_COLORS,
  SHOWCASE_CYCLE_MS,
  SHOWCASE_HOLD_MS,
  SHOWCASE_MAX_WAIT_MS,
  SHOWCASE_MOVE_MS,
  SHOWCASE_PRELOAD_AHEAD,
} from '@/constants/learnerShowcase';
import { ShowcaseCardSlide } from './ShowcaseCardSlide';


// Softer curve for the slide: it starts moving sooner than cubic.
const easeInOutSine = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

export interface ShowcaseStageProps {
  cards: LearnerShowcaseCard[];
  paused: boolean;
  onSelect: (card: LearnerShowcaseCard) => void;
  auraRef: React.RefObject<HTMLDivElement>;
  wordRef: React.RefObject<HTMLDivElement>;
}

export const ShowcaseStage: React.FC<ShowcaseStageProps> = ({
  cards,
  paused,
  onSelect,
  auraRef,
}) => {
  const [active, setActive] = useState(0);
  // Cards 0..loadCount-1 may download. It only grows, so nothing is downloaded twice.
  const [loadCount, setLoadCount] = useState(1);
  const readyRef = useRef(new Set<string>());
  const handleReady = useCallback((cardId: string) => {
    readyRef.current.add(cardId);
  }, []);

  const stageRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pausedRef = useRef(paused);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerCurrentRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef({ w: 0, h: 0 });
  const visibleRef = useRef(true);
  // One stable ref callback per card, so memoised cards don't re-render on every slide.
  const refSetters = useRef<((el: HTMLDivElement | null) => void)[]>([]);
  const setCardRef = (i: number) =>
    (refSetters.current[i] ??= (el) => {
      cardRefs.current[i] = el;
    });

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
    const aura = auraRef.current;
    if (!n || !stage) return undefined;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sizeRef.current = { w: stage.clientWidth, h: stage.clientHeight };

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        sizeRef.current = { w: rect.width, h: rect.height };
      }
    });
    ro.observe(stage);

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    let shown = -1;
    let laidOut = false;
    let waited = 0;
    let allowed = 1;

    const frame = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;

      // Skip all DOM work while off-screen, tab hidden or modal open.
      // The first frame always runs so the cards get their initial layout.
      if (laidOut && (!visibleRef.current || pausedRef.current || document.hidden)) {
        raf = requestAnimationFrame(frame);
        return;
      }
      laidOut = true;

      // Wait for the picture instead of sliding in a blank card: first for the current card,
      // then, when the hold is over, for the next one.
      const ready = readyRef.current;
      const currentIdx = Math.floor(elapsed / SHOWCASE_CYCLE_MS) % n;
      const held = elapsed % SHOWCASE_CYCLE_MS;
      const currentId = cards[currentIdx].cardId;
      const nextId = cards[(currentIdx + 1) % n].cardId;
      const holdEnding = held < SHOWCASE_HOLD_MS && held + dt >= SHOWCASE_HOLD_MS;
      const waitingFor = !ready.has(currentId)
        ? currentId
        : holdEnding && !ready.has(nextId)
          ? nextId
          : null;
      if (!pausedRef.current && !document.hidden) {
        if (waitingFor === null) {
          elapsed += dt;
          waited = 0;
        } else {
          waited += dt;
          if (waited >= SHOWCASE_MAX_WAIT_MS) {
            ready.add(waitingFor);
            waited = 0;
          }
          // While waiting for the very first card, skip all DOM work so the
          // browser's main thread is free to finish the image decode without
          // competing with rAF style recalculations — this eliminates the
          // dropped frames visible on card 0 loop 0.
          if (elapsed === 0) {
            raf = requestAnimationFrame(frame);
            return;
          }
        }
      }

      // Download one card at a time, nearest first, so it gets the whole connection.
      const loadLimit = Math.min(n, currentIdx + 1 + SHOWCASE_PRELOAD_AHEAD);
      if (allowed < loadLimit && ready.has(cards[allowed - 1].cardId)) {
        allowed += 1;
        setLoadCount((count) => Math.max(count, allowed));
      }

      const { w, h } = sizeRef.current;
      if (!w || !h) {
        raf = requestAnimationFrame(frame);
        return;
      }

      const cycle = Math.floor(elapsed / SHOWCASE_CYCLE_MS);
      const r = elapsed - cycle * SHOWCASE_CYCLE_MS;
      const moving = n > 1 && r >= SHOWCASE_HOLD_MS;
      const fr = !moving
        ? 0
        : reduce
          ? 1
          : easeInOutSine((r - SHOWCASE_HOLD_MS) / SHOWCASE_MOVE_MS);
      const p = n > 1 ? cycle + fr : 0;
      const frac = p - Math.floor(p);
      // Update title, dots and glow only after the card lands, never mid-slide.
      const idx = Math.floor(p) % n;

      if (idx !== shown) {
        shown = idx;
        setActive(idx);
        aura?.style.setProperty('--ls-ac', SHOWCASE_AURA_COLORS[idx % SHOWCASE_AURA_COLORS.length]);
      }

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${(r / SHOWCASE_CYCLE_MS).toFixed(3)})`;
      }

      // Card size follows the stage so the whole image is always visible.
      const cw = Math.round(Math.max(240, Math.min(w * 0.78, 860, h * 0.88 * 1.6)));
      const ch = Math.round(cw / 1.6);
      const pt = pointerTargetRef.current;
      const pc = pointerCurrentRef.current;
      const lerp = 1 - Math.exp(-dt * 0.012);
      pc.x += (pt.x - pc.x) * lerp;
      pc.y += (pt.y - pc.y) * lerp;

      // Float only after landing: a gentle lift and settle that starts and ends at zero.
      const float =
        reduce || moving || n < 2
          ? 0
          : -10 * Math.sin(Math.PI * easeInOutSine(Math.min(1, r / SHOWCASE_HOLD_MS)));

      cardRefs.current.forEach((el, i) => {
        if (!el) return;
        // Only two cards matter: 0 = current (exits left), 1 = next (enters from the right).
        // The next card is painted at the landing, so it has the whole hold to get ready
        // and nothing new has to load mid-slide, on the first loop or any later one.
        const offset = (i - idx + n) % n;
        if (offset > 1) {
          if (el.style.visibility !== 'hidden') {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
          }
          return;
        }

        const d = offset - frac;
        const a = Math.abs(d);
        const focus = Math.max(0, 1 - a);
        const side = d < 0 ? -1 : 1;
        const bob = a < 0.5 ? float : 0;
        // Same fade for entry and exit, so one is the exact mirror of the other.
        // 0.001 keeps the waiting card painted while it is still invisible to the eye.
        const fade = Math.max(0.001, Math.min(1, (1 - a) * 8));

        // Fit the card inside cw x ch using the picture's shape, so no empty bands show.
        const ratio = Number(el.dataset.ratio) || cw / ch;
        const boxW = Math.round(Math.min(cw, ch * ratio));
        const boxKey = `${boxW}x${Math.round(boxW / ratio)}`;
        if (el.dataset.box !== boxKey) {
          el.dataset.box = boxKey;
          el.style.width = `${boxW}px`;
          el.style.height = `${Math.round(boxW / ratio)}px`;
        }

        const shiftX = (side * a * w * 0.48).toFixed(1);
        const shiftY = bob.toFixed(1);
        const shiftZ = (-a * 360).toFixed(1);
        const rotY = (-d * 42 + pc.x * 6 * focus).toFixed(2);
        const rotX = (-pc.y * 4 * focus + (bob / 12) * 1.4).toFixed(2);
        const scale = (1 - a * 0.14).toFixed(4);

        el.style.visibility = 'visible';
        el.style.opacity = fade.toFixed(3);
        // Swap the stacking order once, at the halfway point, the same way on every loop.
        el.style.zIndex = a < 0.5 ? '2' : '1';
        el.style.pointerEvents = a < 0.3 ? 'auto' : 'none';
        el.style.transform =
          `translate(-50%,-50%) translate3d(${shiftX}px,${shiftY}px,${shiftZ}px) ` +
          `rotateY(${rotY}deg) rotateX(${rotX}deg) scale(${scale})`;
      });

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [cards, auraRef]);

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
        className="relative h-showcase-stage-sm md:h-showcase-stage-md lg:h-showcase-stage-lg select-none overflow-hidden perspective-showcase mask-showcase-stage"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointerTargetRef.current = {
            x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2)),
            y: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2)),
          };
        }}
        onPointerLeave={() => {
          pointerTargetRef.current = { x: 0, y: 0 };
        }}
      >
        {cards.map((card, i) => (
          <ShowcaseCardSlide
            key={card.cardId}
            ref={setCardRef(i)}
            card={card}
            onSelect={onSelect}
            load={i < loadCount}
            onReady={handleReady}
          />
        ))}
      </div>

      {/* caption */}
      {current && (
        <div className="relative -mt-1 md:-mt-3 lg:mt-0 flex flex-col items-center px-4 text-center">
          <div key={current.cardId} className="ls-rise flex flex-col items-center">
            <h3 className="font-['Poppins'] max-w-3xl text-lg font-bold leading-snug text-showcase-ink md:text-showcase-caption">
              {current.title}
            </h3>
            <p className="font-['Poppins'] mt-1 text-sm text-showcase-muted">
              {[current.learnerName, subline].filter(Boolean).join('  •  ')}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-showcase-dot-gap">
            {cards.map((c, i) => (
              <i key={c.cardId} className={`ls-dot ${i === active ? 'on' : ''}`} />
            ))}
          </div>
          <Link
            to={
              current
                ? `/gallery/school-students?topic=${
                    current.contentType === 'project' ? 'Projects' : 'Certificates'
                  }&media=${current.mediaKind === 'video' ? 'video' : 'photo'}`
                : '/gallery/school-students'
            }
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-showcase-border bg-showcase-cream px-5 py-2 text-sm font-semibold text-showcase-ink-warm no-underline shadow-sm backdrop-blur transition-colors hover:border-showcase-ink-warm hover:bg-showcase-ink-warm hover:text-white"
          >
            <span>View All</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
};