import { HOME_VIEW } from './navigation';

export const HOME_TAB_DESTINATION = HOME_VIEW;

/** Ordered keys rendered in the floating bottom navigation bar. */
export const NAV_TAB_KEYS = ['home', 'tonight', 'recipes', 'shopping', 'fridge', 'more'] as const;
export type NavTabKey = (typeof NAV_TAB_KEYS)[number];

/** Smart destination for the primary Tonight tab: Vote/Cook when a meal is in play, otherwise Spinner. */
export const tonightTabDestination = (hasActiveMeal: boolean): number => (hasActiveMeal ? 3 : 0);

/** Which bottom tab owns each stable internal view id. */
export const TAB_OF_VIEW: Record<number, NavTabKey> = {
  0: 'tonight',
  3: 'tonight',
  8: 'home',
  5: 'recipes',
  6: 'shopping',
  2: 'fridge',
  1: 'more',
  4: 'more',
  7: 'more',
  9: 'more',
  10: 'more',
};

export const isHomeView = (view: number): boolean => view === HOME_VIEW;
export const showGlobalStatusChrome = (view: number): boolean => !isHomeView(view);
export const showBottomNavigation = (_view: number): boolean => true;
export const showTonightPanel = (view: number): boolean => !isHomeView(view);
