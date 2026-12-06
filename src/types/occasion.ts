export type OccasionDietTag = 'meat' | 'vegetarian' | 'vegan';

export type OccasionChefCategory =
  | 'centrepiece'
  | 'roasties'
  | 'sides'
  | 'gravy'
  | 'prep'
  | 'leftovers';

export type OccasionShoppingAisle =
  | 'Butcher & Main'
  | 'Veg & Produce'
  | 'Dairy & Fats'
  | 'Pantry & Seasoning'
  | 'Baking & Pudding'
  | 'Drinks & Essentials';

export interface OccasionShoppingItem {
  id: string;
  name: string;
  aisle: OccasionShoppingAisle;
  /** Quantity per `perGuests` people (e.g. 200 g per 1 guest, or 1 jar per 6 guests). */
  baseQty: number;
  unit: string;
  perGuests: number;
  /** Round scaled quantity up to whole units (jars, packs, bunches) vs nearest 50g/25ml. */
  roundMode?: 'ceil' | 'nearest50' | 'nearest10' | 'half';
  estimatedGbpPerUnit: number;
  cashbackHint?: string;
  /** If set, item is only included when one of these centrepiece ids is selected. */
  centrepieceIds?: string[];
  /** Optional note shown under the item name. */
  note?: string;
}

export interface OccasionCentrepiece {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  dietTag: OccasionDietTag;
  /** Recommended raw weight in kg per guest. */
  weightKgPerGuest: number;
  minWeightKg: number;
  maxWeightKg: number;
  /** Cooking formula: baseCookMins + weightKg * cookMinsPerKg (rounded to nearest 5 mins). */
  baseCookMins: number;
  cookMinsPerKg: number;
  restMins: number;
  ovenTempC: number;
  finishTempC?: number;
  probeTargetC: string;
  estimatedGbpPerKg: number;
  carvingNote: string;
}

export interface OccasionPrepPhase {
  id: string;
  windowLabel: string;
  subtitle: string;
  tasks: {
    id: string;
    title: string;
    detail: string;
    chefCredit?: string;
  }[];
}

export type OccasionTimeAnchor =
  | 'serve'
  | 'centrepiece-in'
  | 'centrepiece-out'
  | 'centrepiece-uncover';

export interface OccasionDayStep {
  id: string;
  title: string;
  detail: string;
  anchor: OccasionTimeAnchor;
  /** Minutes relative to the anchor (negative = before anchor, positive = after anchor). */
  offsetMins: number;
  category: OccasionChefCategory;
  ovenTempC?: number;
  chefCredit?: string;
  centrepieceIds?: string[];
}

export interface OccasionChefTip {
  id: string;
  chef: string;
  knownFor: string;
  category: OccasionChefCategory;
  headline: string;
  tip: string;
  appliesToStepId?: string;
}

export interface OccasionCashbackPlay {
  id: string;
  platformId:
    | 'jamdoughnut'
    | 'shopmium'
    | 'checkoutsmart'
    | 'greenjinn'
    | 'topcashback'
    | 'quidco'
    | 'shoppix'
    | 'storewards';
  stepNumber: number;
  title: string;
  howItWorks: string;
  bestFor: string;
  typicalSavingLabel: string;
  /** Estimated percentage saving on basket (for JamDoughnut) or flat GBP estimate. */
  estPercent?: number;
  estFlatGbp?: number;
}

export interface OccasionPack {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  heroPhoto: string;
  defaultGuests: number;
  minGuests: number;
  maxGuests: number;
  defaultServeTime: string;
  serveTimeOptions: string[];
  centrepieces: OccasionCentrepiece[];
  prepAheadPhases: OccasionPrepPhase[];
  daySteps: OccasionDayStep[];
  chefTips: OccasionChefTip[];
  shoppingItems: OccasionShoppingItem[];
  cashbackPlays: OccasionCashbackPlay[];
}

export interface ComputedCentrepieceTiming {
  centrepiece: OccasionCentrepiece;
  weightKg: number;
  cookMins: number;
  restMins: number;
  totalMinsBeforeServe: number;
  estimatedMainGbp: number;
}

export interface ComputedTimelineStep {
  id: string;
  timeString: string;
  minutesFromMidnight: number;
  title: string;
  detail: string;
  category: OccasionChefCategory;
  ovenTempC?: number;
  chefCredit?: string;
  done: boolean;
}

export interface ComputedShoppingItem {
  id: string;
  name: string;
  aisle: OccasionShoppingAisle;
  quantityLabel: string;
  scaledQty: number;
  unit: string;
  estimatedGbp: number;
  cashbackHint?: string;
  note?: string;
}
