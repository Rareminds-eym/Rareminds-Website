import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchApprovedLearnerShowcase,
  type LearnerShowcaseCard,
} from '@/lib/skillpassportClient';
import {
  SHOWCASE_FETCH_LIMIT,
  SHOWCASE_FILTER_TABS,
  type ShowcaseFilter,
} from '@/constants/learnerShowcase';
import { ShowcaseDetailModal } from './ShowcaseDetailModal';
import { ShowcaseStage } from './ShowcaseStage';

export const LearnerShowcase: React.FC = () => {
  const auraRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const [cards, setCards] = useState<LearnerShowcaseCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageLoaded, setPageLoaded] = useState(
    () => typeof document === 'undefined' || document.readyState === 'complete',
  );
  const [filter, setFilter] = useState<ShowcaseFilter>('all');
  const [selectedCard, setSelectedCard] = useState<LearnerShowcaseCard | null>(null);

  useEffect(() => {
    if (document.readyState === 'complete') {
      setPageLoaded(true);
      return undefined;
    }
    const onLoad = () => setPageLoaded(true);
    window.addEventListener('load', onLoad, { once: true });
    return () => window.removeEventListener('load', onLoad);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetchApprovedLearnerShowcase(SHOWCASE_FETCH_LIMIT, controller.signal)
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

  return (
    <section
      aria-label="Learners Showcase"
      className="ls-section relative isolate overflow-hidden border-t border-showcase-border"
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
          className="ls-word absolute left-1/2 top-showcase-word-sm-top md:top-showcase-word-lg-top select-none whitespace-nowrap text-showcase-word-sm md:text-showcase-word-lg font-bold leading-none tracking-showcase-word"
        >
          Rareminds
        </div>
      </div>

      <div className="relative mx-auto max-w-showcase-container px-5 py-10 md:px-14 md:py-12">
        <div className="mb-0 md:mb-2 lg:mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="w-full text-center text-xl font-bold text-showcase-ink md:w-auto md:text-left md:text-showcase-title">
            Learners Showcase
          </h2>

          <div
            role="group"
            aria-label="Filter showcase"
            className="inline-flex max-w-full rounded-full border border-showcase-border bg-showcase-cream-soft p-1 shadow-sm backdrop-blur"
          >
            {SHOWCASE_FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs md:px-4 md:py-2 md:text-sm font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-showcase-ink-warm text-white'
                    : 'text-showcase-muted hover:text-showcase-ink-warm'
                }`}
              >
                {tab.label}
                <span className="ml-1.5 opacity-70">{counts[tab.id]}</span>
              </button>
            ))}
          </div>
        </div>

        {loading || !pageLoaded ? (
          <div className="h-showcase-stage-sm md:h-showcase-stage-md lg:h-showcase-stage-lg animate-pulse rounded-2xl bg-slate-200/60" />
        ) : visibleCards.length === 0 ? (
          <div className="h-showcase-stage-sm md:h-showcase-stage-md lg:h-showcase-stage-lg flex items-center justify-center rounded-2xl bg-slate-100/50">
            <p className="text-center text-slate-500 text-sm">
              No {filter === 'all' ? 'learner projects or certificates' : filter === 'project' ? 'projects' : 'certificates'} to display.
            </p>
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

      {selectedCard && (
        <ShowcaseDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />
      )}
    </section>
  );
};
