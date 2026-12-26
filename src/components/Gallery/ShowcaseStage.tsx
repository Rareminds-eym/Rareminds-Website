import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { LearnerShowcaseCard } from '@/lib/skillpassportClient';
import {
  SHOWCASE_AURA_COLORS,
  SHOWCASE_CYCLE_MS,
  SHOWCASE_HOLD_MS,
  SHOWCASE_MOVE_MS,
  SHOWCASE_SPARK_GOLD_RGB,
  SHOWCASE_SPARK_WHITE_RGB,
} from '@/constants/learnerShowcase';
import { ShowcaseCardSlide } from './ShowcaseCardSlide';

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
  wordRef,
}) => {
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
          rgb: Math.random() < 0.65 ? SHOWCASE_SPARK_GOLD_RGB : SHOWCASE_SPARK_WHITE_RGB,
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

      const cycle = Math.floor(elapsed / SHOWCASE_CYCLE_MS);
      const r = elapsed - cycle * SHOWCASE_CYCLE_MS;
      const moving = n > 1 && r >= SHOWCASE_HOLD_MS;
      const fr = !moving
        ? 0
        : reduce
          ? 1
          : easeInOutCubic((r - SHOWCASE_HOLD_MS) / SHOWCASE_MOVE_MS);
      const p = n > 1 ? cycle + fr : 0;
      const pm = p % n;
      const idx = Math.round(p) % n;

      if (idx !== shown) {
        shown = idx;
        setActive(idx);
        aura?.style.setProperty('--ls-ac', SHOWCASE_AURA_COLORS[idx % SHOWCASE_AURA_COLORS.length]);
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
        progressRef.current.style.transform = `scaleX(${(r / SHOWCASE_CYCLE_MS).toFixed(3)})`;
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
        ctx.strokeStyle = `rgba(${SHOWCASE_SPARK_GOLD_RGB},${(1 - fr) * 0.6})`;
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
        className="relative h-showcase-stage-sm md:h-showcase-stage-md lg:h-showcase-stage-lg select-none overflow-hidden perspective-showcase mask-showcase-stage"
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
          <ShowcaseCardSlide
            key={card.cardId}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            card={card}
            onSelect={onSelect}
          />
        ))}

        <canvas
          ref={fxRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-showcase-fx h-full w-full"
        />
      </div>

      {/* caption */}
      {current && (
        <div className="relative mt-3 md:mt-4 lg:mt-6 flex flex-col items-center px-4 text-center">
          <div key={current.cardId} className="ls-rise flex flex-col items-center">
            <h3 className="max-w-3xl text-lg font-bold leading-snug text-showcase-ink md:text-showcase-caption">
              {current.title}
            </h3>
            <p className="mt-1 text-sm text-showcase-muted">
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
