
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { LearnerShowcaseCard } from '@/lib/skillpassportClient';
import {
  SHOWCASE_AURA_COLORS,
  SHOWCASE_CYCLE_MS,
  SHOWCASE_HOLD_MS,
  SHOWCASE_MOVE_MS,
} from '@/constants/learnerShowcase';
import { ShowcaseCardSlide } from './ShowcaseCardSlide';

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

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

      if (!pausedRef.current && !document.hidden) elapsed += dt;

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
      const pm = p % n;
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
        let d = i - pm;
        d = ((((d + n / 2) % n) + n) % n) - n / 2;
        const a = Math.abs(d);
        const focus = Math.max(0, 1 - a);
        const side = d < 0 ? -1 : 1;
        const bob = a < 0.5 ? float : 0;
        // Solid while moving; neighbours stay painted (0.001) so they don't pop in.
        // Same fade and path on both sides.
        const fade = a > 1.6 ? 0 : Math.max(0.001, Math.min(1, (1 - a) * (d > 0 ? 8 : 4)));

        // Fit the card inside cw x ch using the picture's shape, so no empty bands show.
        const ratio = Number(el.dataset.ratio) || cw / ch;
        const boxW = Math.round(Math.min(cw, ch * ratio));
        const boxKey = `${boxW}x${Math.round(boxW / ratio)}`;
        if (el.dataset.box !== boxKey) {
          el.dataset.box = boxKey;
          el.style.width = `${boxW}px`;
          el.style.height = `${Math.round(boxW / ratio)}px`;
        }

        if (fade === 0) {
          if (el.style.visibility !== 'hidden') {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
          }
          return;
        }

        const shiftX = (side * a * w * 0.48).toFixed(1);
        const shiftY = bob.toFixed(1);
        const shiftZ = (-a * 360).toFixed(1);
        const rotY = (-d * 42 + pc.x * 6 * focus).toFixed(2);
        const rotX = (-pc.y * 4 * focus + (bob / 12) * 1.4).toFixed(2);
        const scale = (1 - a * 0.14).toFixed(4);

        el.style.visibility = 'visible';
        el.style.opacity = fade.toFixed(3);
        el.style.zIndex = String(100 - Math.round(a * 10));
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