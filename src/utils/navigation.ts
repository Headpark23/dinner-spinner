export const HOME_VIEW = 8;
export const DEALS_VIEW = 9;
export const CHRISTMAS_VIEW = 10;
export const OCCASIONS_VIEW = 10;

// Indexed by the stable internal view id. Home was added at 8 so existing
// links, notifications and shared state can keep their original ids.
export const VIEW_PATHS = [
  '/spinner',
  '/takeaway',
  '/fridge',
  '/tonight',
  '/stats',
  '/recipes',
  '/shopping',
  '/more',
  '/',
  '/deals',
  '/christmas',
] as const;

const QUERY_VIEWS: Record<string, number> = {
  '0': 0,
  spinner: 0,
  machine: 0,
  '1': 1,
  takeaway: 1,
  '2': 2,
  pantry: 2,
  kitchen: 2,
  '3': 3,
  vote: 3,
  voting: 3,
  tonight: 3,
  '4': 4,
  stats: 4,
  scorecard: 4,
  '5': 5,
  recipes: 5,
  '6': 6,
  shopping: 6,
  '7': 7,
  more: 7,
  '8': HOME_VIEW,
  home: HOME_VIEW,
  '9': DEALS_VIEW,
  deals: DEALS_VIEW,
  '10': CHRISTMAS_VIEW,
  christmas: CHRISTMAS_VIEW,
  xmas: CHRISTMAS_VIEW,
  occasions: OCCASIONS_VIEW,
  party: OCCASIONS_VIEW,
};

export function viewFromPath(pathname: string): number | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/kitchen') return 2;
  if (clean === '/occasions') return OCCASIONS_VIEW;
  const index = VIEW_PATHS.indexOf(clean as (typeof VIEW_PATHS)[number]);
  return index === -1 ? null : index;
}

export function viewFromQuery(value: string | null): number | null {
  if (value === null) return null;
  return QUERY_VIEWS[value.trim().toLowerCase()] ?? null;
}

export function pathForView(view: number): string {
  return VIEW_PATHS[view] ?? VIEW_PATHS[HOME_VIEW];
}

export const VIEW_LABELS: Record<number, string> = {
  0: 'Spinner',
  1: 'Takeaway',
  2: 'Kitchen',
  3: 'Tonight',
  4: 'History',
  5: 'Recipes',
  6: 'Shopping',
  7: 'More',
  [HOME_VIEW]: 'Home',
  [DEALS_VIEW]: 'Deals',
  [OCCASIONS_VIEW]: 'Occasions',
};

export function viewLabel(view: number): string {
  return VIEW_LABELS[view] ?? 'Home';
}

/** Keep the photographic Home visible; begin first-run setup only when Spin is chosen. */
export function shouldShowWelcomeSheet(view: number, onboarded: boolean): boolean {
  return !onboarded && view === 0;
}
