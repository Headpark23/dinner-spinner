import { HOME_VIEW } from './navigation';

export const HOME_TAB_DESTINATION = HOME_VIEW;

/** Which bottom tab owns each stable internal view id. */
export const TAB_OF_VIEW: Record<number, string> = {
  0: 'home',
  3: 'home',
  8: 'home',
  5: 'recipes',
  6: 'shopping',
  2: 'fridge',
  1: 'more',
  4: 'more',
  7: 'more',
};

export const isHomeView = (view: number): boolean => view === HOME_VIEW;
export const showGlobalStatusChrome = (view: number): boolean => !isHomeView(view);
export const showBottomNavigation = (view: number): boolean => !isHomeView(view);
export const showTonightPanel = (view: number): boolean => !isHomeView(view);
