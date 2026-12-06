import type {
  ComputedCentrepieceTiming,
  ComputedShoppingItem,
  ComputedTimelineStep,
  OccasionCentrepiece,
  OccasionPack,
  OccasionShoppingAisle,
  OccasionShoppingItem,
} from '../types/occasion';

/** Parse "HH:MM" into minutes from midnight (0..1439). Falls back to 14:00 (840). */
export function parseTimeToMinutes(timeString: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeString.trim());
  if (!match) return 14 * 60;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return h * 60 + m;
}

/** Format minutes from midnight into zero-padded "HH:MM", wrapping cleanly within 24h. */
export function formatMinutesToTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Format a duration in minutes into a friendly UK string like "2h 35m" or "45m". */
export function formatDurationMins(mins: number): string {
  const rounded = Math.max(0, Math.round(mins));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Round to nearest 0.5 kg with sensible clamping. */
function roundHalfKg(kg: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, kg));
  return Math.round(clamped * 2) / 2;
}

/** Compute recommended weight, total oven time, resting time, and main cost for a centrepiece + guest count. */
export function calculateCentrepieceTiming(
  centrepiece: OccasionCentrepiece,
  guests: number
): ComputedCentrepieceTiming {
  const safeGuests = Math.max(1, Math.round(guests));
  const weightKg = roundHalfKg(
    safeGuests * centrepiece.weightKgPerGuest,
    centrepiece.minWeightKg,
    centrepiece.maxWeightKg
  );
  const rawCook = centrepiece.baseCookMins + weightKg * centrepiece.cookMinsPerKg;
  const cookMins = Math.max(25, Math.round(rawCook / 5) * 5);
  const restMins = centrepiece.restMins;
  const totalMinsBeforeServe = cookMins + restMins;
  const estimatedMainGbp = Math.round(weightKg * centrepiece.estimatedGbpPerKg * 100) / 100;

  return {
    centrepiece,
    weightKg,
    cookMins,
    restMins,
    totalMinsBeforeServe,
    estimatedMainGbp,
  };
}

/**
 * Build a chronologically ordered, backwards-scheduled day-of timeline for an occasion.
 * All steps resolve to exact HH:MM strings compatible with `stepDelays()` in `stepAlerts.ts`.
 */
export function buildOccasionTimeline(
  pack: OccasionPack,
  centrepieceId: string,
  guests: number,
  serveTime: string,
  doneIds: ReadonlySet<string> = new Set()
): {
  timing: ComputedCentrepieceTiming;
  steps: ComputedTimelineStep[];
} {
  const centrepiece =
    pack.centrepieces.find((c) => c.id === centrepieceId) ?? pack.centrepieces[0];
  const timing = calculateCentrepieceTiming(centrepiece, guests);
  const serveMins = parseTimeToMinutes(serveTime);

  const centrepieceOutMins = serveMins - timing.restMins;
  const centrepieceInMins = centrepieceOutMins - timing.cookMins;
  const centrepieceUncoverMins = centrepieceOutMins - Math.min(40, Math.round(timing.cookMins * 0.25));

  const anchorTime = (anchor: OccasionPack['daySteps'][number]['anchor']): number => {
    switch (anchor) {
      case 'serve':
        return serveMins;
      case 'centrepiece-out':
        return centrepieceOutMins;
      case 'centrepiece-in':
        return centrepieceInMins;
      case 'centrepiece-uncover':
        return centrepieceUncoverMins;
    }
  };

  const replaceTokens = (text: string): string =>
    text
      .replaceAll('{centrepiece}', centrepiece.name)
      .replaceAll('{weightKg}', `${timing.weightKg}kg`)
      .replaceAll('{cookDuration}', formatDurationMins(timing.cookMins))
      .replaceAll('{restDuration}', formatDurationMins(timing.restMins))
      .replaceAll('{ovenTempC}', `${centrepiece.ovenTempC}°C`)
      .replaceAll('{probeTargetC}', centrepiece.probeTargetC);

  const steps: ComputedTimelineStep[] = pack.daySteps
    .filter((step) => !step.centrepieceIds || step.centrepieceIds.includes(centrepiece.id))
    .map((step) => {
      const minutesFromMidnight = anchorTime(step.anchor) + step.offsetMins;
      return {
        id: step.id,
        timeString: formatMinutesToTime(minutesFromMidnight),
        minutesFromMidnight,
        title: replaceTokens(step.title),
        detail: replaceTokens(step.detail),
        category: step.category,
        ovenTempC: step.ovenTempC,
        chefCredit: step.chefCredit,
        done: doneIds.has(step.id),
      };
    })
    .sort((a, b) => a.minutesFromMidnight - b.minutesFromMidnight);

  return { timing, steps };
}

function scaleItemQuantity(item: OccasionShoppingItem, guests: number): number {
  const raw = (item.baseQty * guests) / item.perGuests;
  switch (item.roundMode ?? 'ceil') {
    case 'nearest50':
      return Math.max(50, Math.round(raw / 50) * 50);
    case 'nearest10':
      return Math.max(10, Math.round(raw / 10) * 10);
    case 'half':
      return Math.max(0.5, Math.ceil(raw * 2) / 2);
    case 'ceil':
    default:
      return Math.max(1, Math.ceil(raw));
  }
}

function formatScaledQty(qty: number, unit: string): string {
  if (unit === 'g' && qty >= 1000) {
    const kg = Math.round((qty / 1000) * 10) / 10;
    return `${kg}kg`;
  }
  if (unit === 'ml' && qty >= 1000) {
    const l = Math.round((qty / 1000) * 10) / 10;
    return `${l}L`;
  }
  if (unit === 'g' || unit === 'ml' || unit === 'kg') {
    return `${qty}${unit}`;
  }
  if (qty === 1) return `1 ${unit}`;
  // Simple pluralisation for common pack/item units
  const alreadyPlural = /s$/i.test(unit) || unit.includes('(');
  return `${qty} ${alreadyPlural ? unit : `${unit}s`}`;
}

export const AISLE_ORDER: OccasionShoppingAisle[] = [
  'Butcher & Main',
  'Veg & Produce',
  'Dairy & Fats',
  'Pantry & Seasoning',
  'Baking & Pudding',
  'Drinks & Essentials',
];

/** Build the scaled shopping list + estimated GBP basket cost for an occasion. */
export function buildOccasionShoppingList(
  pack: OccasionPack,
  centrepieceId: string,
  guests: number
): {
  items: ComputedShoppingItem[];
  byAisle: { aisle: OccasionShoppingAisle; items: ComputedShoppingItem[] }[];
  estimatedTotalGbp: number;
} {
  const centrepiece =
    pack.centrepieces.find((c) => c.id === centrepieceId) ?? pack.centrepieces[0];
  const timing = calculateCentrepieceTiming(centrepiece, guests);

  const mainItem: ComputedShoppingItem = {
    id: `main-${centrepiece.id}`,
    name: `${centrepiece.name} (${timing.weightKg}kg)`,
    aisle: 'Butcher & Main',
    quantityLabel: `${timing.weightKg}kg`,
    scaledQty: timing.weightKg,
    unit: 'kg',
    estimatedGbp: timing.estimatedMainGbp,
    cashbackHint: 'Use JamDoughnut supermarket gift card for 2–4% instant cashback',
    note: centrepiece.tagline,
  };

  const scaledItems: ComputedShoppingItem[] = pack.shoppingItems
    .filter((item) => !item.centrepieceIds || item.centrepieceIds.includes(centrepiece.id))
    .map((item) => {
      const scaledQty = scaleItemQuantity(item, guests);
      const unitMultiplier = scaledQty / item.baseQty;
      const estimatedGbp = Math.round(unitMultiplier * item.estimatedGbpPerUnit * 100) / 100;
      return {
        id: item.id,
        name: item.name,
        aisle: item.aisle,
        quantityLabel: formatScaledQty(scaledQty, item.unit),
        scaledQty,
        unit: item.unit,
        estimatedGbp,
        cashbackHint: item.cashbackHint,
        note: item.note,
      };
    });

  const allItems = [mainItem, ...scaledItems];
  const estimatedTotalGbp =
    Math.round(allItems.reduce((sum, item) => sum + item.estimatedGbp, 0) * 100) / 100;

  const byAisle = AISLE_ORDER.map((aisle) => ({
    aisle,
    items: allItems.filter((item) => item.aisle === aisle),
  })).filter((group) => group.items.length > 0);

  return { items: allItems, byAisle, estimatedTotalGbp };
}

/** Convert occasion shopping items into inputs ready for `DinnerContext.addShoppingItems`. */
export function toShoppingInputs(items: ComputedShoppingItem[]): { name: string }[] {
  return items.map((item) => ({
    name: `${item.name} (${item.quantityLabel})`,
  }));
}

/** Estimate total potential cashback stack savings for a given basket total in GBP. */
export function estimateCashbackStackGbp(pack: OccasionPack, basketGbp: number): number {
  const total = pack.cashbackPlays.reduce((sum, play) => {
    if (play.estPercent) return sum + (basketGbp * play.estPercent) / 100;
    if (play.estFlatGbp) return sum + play.estFlatGbp;
    return sum;
  }, 0);
  return Math.round(total * 100) / 100;
}
