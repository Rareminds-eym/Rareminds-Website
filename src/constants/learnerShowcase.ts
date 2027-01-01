export const SHOWCASE_HOLD_MS = 1600; // how long each card rests in the centre
export const SHOWCASE_MOVE_MS = 1500; // how long the hand-off to the next card takes
export const SHOWCASE_CYCLE_MS = SHOWCASE_HOLD_MS + SHOWCASE_MOVE_MS;
export const SHOWCASE_FETCH_LIMIT = 40;

// Soft colour wash behind the 3D stage; cycles with every card.
export const SHOWCASE_AURA_COLORS = [
  'rgba(201,162,39,0.34)', // gold
  'rgba(14,159,154,0.22)', // teal
  'rgba(181,83,95,0.26)', // rose
  'rgba(99,102,241,0.22)', // indigo
] as const;

export type ShowcaseFilter = 'all' | 'project' | 'certificate';

export const SHOWCASE_FILTER_TABS: ReadonlyArray<{ id: ShowcaseFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'project', label: 'Projects' },
  { id: 'certificate', label: 'Certificates' },
];
