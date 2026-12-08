/**
 * Shop-bought products from Open Food Facts (https://world.openfoodfacts.org), the free, open food database.
 * The server fetches them; this file turns the raw records into something small and tidy, and checks a product
 * against the household's diets and avoid lists using the label's declared allergens as well as its ingredients.
 * Like the rest of the diet checks it is a helping hand, not a guarantee: always read the pack.
 *
 * Open Food Facts data is under the Open Database License, so wherever it is shown we credit it (FOOD_FACTS_CREDIT).
 */
import { DietId, DIETS, ingredientBreaks, isDietId } from './diets';
import { mentions } from './avoid';
import type { PersonPrefs, Clash } from './memberDiets';

export const FOOD_FACTS_CREDIT = 'Product data from Open Food Facts (openfoodfacts.org), ODbL licence';

export interface FoodNutrition {
  kcal: number | null;
  fat: number | null;
  saturates: number | null;
  carbs: number | null;
  sugars: number | null;
  fibre: number | null;
  protein: number | null;
  salt: number | null;
}

export interface FoodProduct {
  barcode: string;
  name: string;
  brand: string;
  quantity: string;
  image: string | null;
  /** Per 100g (or 100ml). */
  per100: FoodNutrition;
  /** "a" (best) to "e", or null when not graded. */
  nutriScore: 'a' | 'b' | 'c' | 'd' | 'e' | null;
  /** Declared allergens, as plain words: "milk", "gluten". */
  allergens: string[];
  /** "May contain" warnings, as plain words. */
  traces: string[];
  /** What Open Food Facts worked out from the ingredients. null means it doesn't know. */
  vegan: boolean | null;
  vegetarian: boolean | null;
  ingredients: string;
  url: string;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null;
};

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** "en:milk" -> "milk", "xx:Waitrose" -> "Waitrose", "en:sulphur-dioxide-and-sulphites" -> "sulphur dioxide and sulphites". */
export const tagWord = (tag: string): string => tag.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim();

const tags = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((t): t is string => typeof t === 'string').map(tagWord).filter(Boolean))] : [];

const brandOf = (v: unknown): string => {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const brand = str(list.map((b) => (typeof b === 'string' ? tagWord(b) : '')).filter(Boolean)[0] ?? '', 60);
  // Brand tags often come back all lower-case ("heinz"): give those capitals, leave mixed case ("M&S Food") alone.
  const cased = brand === brand.toLowerCase() ? brand.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : brand;
  // "sainsbury-s" became "Sainsbury S": put the apostrophe back.
  return cased.replace(/(\p{L}) [sS](?=\s|$)/gu, "$1's");
};

const isBarcode = (code: string) => /^\d{8,14}$/.test(code);
export const cleanBarcode = (input: string): string | null => {
  const code = input.replace(/[\s-]/g, '');
  return isBarcode(code) ? code : null;
};

/** Turns one raw Open Food Facts record into a FoodProduct, or null when it has nothing worth showing. */
export function normalizeProduct(raw: any): FoodProduct | null {
  if (!raw || typeof raw !== 'object') return null;
  const barcode = str(raw.code, 20);
  const name = str(raw.product_name_en, 120) || str(raw.product_name, 120);
  if (!isBarcode(barcode) || !name) return null;
  const n = raw.nutriments && typeof raw.nutriments === 'object' ? raw.nutriments : {};
  const analysis: string[] = Array.isArray(raw.ingredients_analysis_tags) ? raw.ingredients_analysis_tags : [];
  const grade = str(raw.nutriscore_grade, 1).toLowerCase();
  const image = str(raw.image_front_small_url, 300) || str(raw.image_small_url, 300);
  return {
    barcode,
    name,
    brand: brandOf(raw.brands),
    quantity: str(raw.quantity, 30),
    image: /^https:\/\/images\.openfoodfacts\.org\//.test(image) ? image : null,
    per100: {
      kcal: num(n['energy-kcal_100g']),
      fat: num(n.fat_100g),
      saturates: num(n['saturated-fat_100g']),
      carbs: num(n.carbohydrates_100g),
      sugars: num(n.sugars_100g),
      fibre: num(n.fiber_100g),
      protein: num(n.proteins_100g),
      salt: num(n.salt_100g),
    },
    nutriScore: /^[a-e]$/.test(grade) ? (grade as FoodProduct['nutriScore']) : null,
    allergens: tags(raw.allergens_tags),
    traces: tags(raw.traces_tags),
    vegan: analysis.includes('en:vegan') ? true : analysis.includes('en:non-vegan') ? false : null,
    vegetarian: analysis.includes('en:vegetarian') ? true : analysis.includes('en:non-vegetarian') ? false : null,
    ingredients: str(raw.ingredients_text_en, 1500) || str(raw.ingredients_text, 1500),
    url: `https://world.openfoodfacts.org/product/${barcode}`,
  };
}

/** UK front-of-pack traffic light for one nutrient per 100g (Department of Health guidance for foods). */
export type Light = 'low' | 'medium' | 'high';
const LIMITS: Record<'fat' | 'saturates' | 'sugars' | 'salt', [number, number]> = {
  fat: [3, 17.5],
  saturates: [1.5, 5],
  sugars: [5, 22.5],
  salt: [0.3, 1.5],
};
export function trafficLight(nutrient: keyof typeof LIMITS, per100g: number | null): Light | null {
  if (per100g == null) return null;
  const [low, high] = LIMITS[nutrient];
  return per100g <= low ? 'low' : per100g > high ? 'high' : 'medium';
}

/** Allergen words (from the label) that rule a product out for a diet. */
const ALLERGEN_DIETS: { words: RegExp; diets: DietId[] }[] = [
  { words: /^(milk|lactose)$/, diets: ['dairy-free', 'vegan'] },
  { words: /^(gluten|wheat|barley|rye|oats|spelt)$/, diets: ['gluten-free'] },
  { words: /^(nuts|peanuts|tree nuts)$/, diets: ['nut-free'] },
  { words: /^eggs?$/, diets: ['vegan'] },
  { words: /^(fish|crustaceans|molluscs)$/, diets: ['vegetarian', 'vegan'] },
];

const dietLabel = (id: DietId) => DIETS.find((d) => d.id === id)?.label.toLowerCase() ?? id;

/** Splits an ingredients list at top-level commas, so "sauce (tomato, salt)" stays one piece's worth of words. */
const ingredientParts = (text: string) =>
  text
    .split(/[,;]/)
    .map((s) => s.replace(/[()[\]_*]/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 80);

/** The diets in the list that this product breaks, by label, Open Food Facts' own analysis, then ingredient words. */
export function productBreaks(p: FoodProduct, diets: DietId[]): DietId[] {
  const out = new Set<DietId>();
  for (const a of p.allergens) {
    for (const rule of ALLERGEN_DIETS) if (rule.words.test(a)) rule.diets.forEach((d) => diets.includes(d) && out.add(d));
  }
  if (p.vegan === false && diets.includes('vegan')) out.add('vegan');
  if (p.vegetarian === false && diets.includes('vegetarian')) out.add('vegetarian');
  if (p.vegetarian === false && diets.includes('vegan')) out.add('vegan');
  const parts = [p.name, ...ingredientParts(p.ingredients)];
  for (const d of diets) {
    if (out.has(d)) continue;
    // Open Food Facts already decided it's fine: trust that over a word match like "cream of tartar".
    if ((d === 'vegan' && p.vegan) || (d === 'vegetarian' && p.vegetarian)) continue;
    if (parts.some((part) => ingredientBreaks(part, [d]))) out.add(d);
  }
  return diets.filter((d) => out.has(d));
}

/** "May contain" notes that matter for the diets, e.g. "may contain nuts" for nut-free. */
export function traceWarnings(p: FoodProduct, diets: DietId[]): string[] {
  const out: string[] = [];
  for (const t of p.traces) {
    if (ALLERGEN_DIETS.some((r) => r.words.test(t) && r.diets.some((d) => diets.includes(d)))) out.push(`may contain ${t}`);
  }
  return out;
}

/**
 * Who the product does not suit. The household's own diets and avoid list come first, under "Household",
 * then each person by name. "May contain" warnings are listed as reasons too, so a nut allergy sees them.
 */
export function productClashes(
  p: FoodProduct,
  household: { diets: DietId[]; avoid: string[] },
  people: PersonPrefs[]
): Clash[] {
  const check = (name: string, diets: DietId[], avoid: string[]): Clash | null => {
    const clean = diets.filter(isDietId);
    const reasons = [
      ...productBreaks(p, clean).map(dietLabel),
      ...traceWarnings(p, clean),
      ...avoid
        .filter((a) => [p.name, p.ingredients, ...p.allergens].some((t) => mentions(t, a)))
        .map((a) => `avoids ${a.toLowerCase()}`),
    ];
    return reasons.length > 0 ? { name, reasons: [...new Set(reasons)] } : null;
  };
  const out: Clash[] = [];
  const base = check('Household', household.diets, household.avoid);
  if (base) out.push(base);
  for (const person of people) {
    const c = check(person.name, person.diets ?? [], person.avoid ?? []);
    if (c) out.push(c);
  }
  return out;
}
