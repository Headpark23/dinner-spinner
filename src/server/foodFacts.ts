/**
 * Looks up shop-bought products on Open Food Facts, the free, open food database. No key is needed.
 * Only the search words or the barcode are sent, never anything about the household.
 * Results are cached in memory for a day so popular products don't hit their servers again and again.
 */
import { FoodProduct, cleanBarcode, normalizeProduct } from '../utils/foodFacts';

const UA = 'DinnerSpinner/1.0 (family dinner app; nutrition and allergen lookups)';
const FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'quantity',
  'nutriments',
  'allergens_tags',
  'traces_tags',
  'ingredients_analysis_tags',
  'ingredients_text',
  'ingredients_text_en',
  'nutriscore_grade',
  'image_front_small_url',
].join(',');

const completeness = (p: FoodProduct) =>
  (p.per100.kcal != null ? 3 : 0) + (p.allergens.length || p.ingredients ? 2 : 0) + (p.image ? 1 : 0) + (p.nutriScore ? 1 : 0);

const DAY = 24 * 60 * 60_000;
const MAX_CACHE = 500;

export function createFoodFacts(doFetch: typeof fetch = fetch, now: () => number = Date.now) {
  const cache = new Map<string, { at: number; value: unknown }>();
  const remember = <T>(key: string, value: T): T => {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(key, { at: now(), value });
    return value;
  };
  const recall = (key: string) => {
    const hit = cache.get(key);
    return hit && now() - hit.at < DAY ? hit.value : undefined;
  };

  async function getJson(url: string): Promise<any> {
    const res = await doFetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Open Food Facts answered ${res.status}`);
    return res.json();
  }

  /** One product by barcode, or null when Open Food Facts doesn't know it. */
  async function byBarcode(input: string): Promise<FoodProduct | null> {
    const code = cleanBarcode(input);
    if (!code) return null;
    const key = `b:${code}`;
    const cached = recall(key);
    if (cached !== undefined) return cached as FoodProduct | null;
    const json = await getJson(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${FIELDS}`);
    const product = json?.status === 0 ? null : normalizeProduct(json?.product);
    return remember(key, product);
  }

  /** Up to 8 products sold in the UK matching the words. */
  async function search(input: string): Promise<FoodProduct[]> {
    const words = input.replace(/["():*\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (words.length < 2) return [];
    const key = `s:${words.toLowerCase()}`;
    const cached = recall(key);
    if (cached !== undefined) return cached as FoodProduct[];
    const q = `${words} countries:"en:united-kingdom"`;
    const json = await getJson(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=24&fields=${FIELDS}`
    );
    const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
    const seen = new Set<string>();
    const products = hits
      .map(normalizeProduct)
      .filter((p): p is FoodProduct => !!p && !seen.has(p.barcode) && !!seen.add(p.barcode))
      // Volunteers fill records in bit by bit: show the ones with nutrition, a photo and ingredients first.
      .map((p, i) => ({ p, i, score: completeness(p) }))
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .map(({ p }) => p)
      .slice(0, 8);
    return remember(key, products);
  }

  return { byBarcode, search };
}
