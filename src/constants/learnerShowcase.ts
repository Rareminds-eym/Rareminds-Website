
export const SHOWCASE_HOLD_MS = 1600; // how long each card rests in the centre
export const SHOWCASE_MOVE_MS = 1500; // how long the hand-off to the next card takes
export const SHOWCASE_CYCLE_MS = SHOWCASE_HOLD_MS + SHOWCASE_MOVE_MS;
export const SHOWCASE_FETCH_LIMIT = 40;
export const SHOWCASE_PRELOAD_AHEAD = 3; // how many upcoming cards may download early
export const SHOWCASE_MAX_WAIT_MS = 20000; // stop waiting for a stuck image after this long

// Soft colour wash behind the 3D stage; cycles with every card.
// Values are defined as Tailwind tokens in tailwind.config.ts (showcase.aura-*)
// and exposed as CSS variables via .ls-aura in index.css.
export const SHOWCASE_AURA_COLORS = [
  'var(--ls-ac-gold)',
  'var(--ls-ac-teal)',
  'var(--ls-ac-rose)',
  'var(--ls-ac-indigo)',
] as const;

export type ShowcaseFilter = 'all' | 'project' | 'certificate';

export const SHOWCASE_FILTER_TABS: ReadonlyArray<{ id: ShowcaseFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'project', label: 'Projects' },
  { id: 'certificate', label: 'Certificates' },
];