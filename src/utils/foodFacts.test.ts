import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBarcode, normalizeProduct, productBreaks, productClashes, trafficLight, FoodProduct } from './foodFacts';
import { createFoodFacts } from '../server/foodFacts';

const rawBeans = {
  code: '5000157024671',
  product_name: 'Baked Beanz',
  brands: 'xx:Heinz',
  quantity: '415g',
  nutriments: { 'energy-kcal_100g': 81, fat_100g: 0.4, 'saturated-fat_100g': 0.1, sugars_100g: 4.7, salt_100g: 0.6, proteins_100g: 4.8 },
  allergens_tags: [],
  ingredients_analysis_tags: ['en:palm-oil-free', 'en:vegan', 'en:vegetarian'],
  ingredients_text: 'Beans (50%), Tomatoes (36%), Water, Sugar, Modified Cornflour, Salt',
  nutriscore_grade: 'a',
  image_front_small_url: 'https://images.openfoodfacts.org/images/products/500/front_en.200.jpg',
};

const product = (over: Partial<FoodProduct> = {}): FoodProduct => ({ ...normalizeProduct(rawBeans)!, ...over });

test('normalizeProduct: tidies a raw record', () => {
  const p = normalizeProduct(rawBeans)!;
  assert.equal(p.name, 'Baked Beanz');
  assert.equal(p.brand, 'Heinz');
  assert.equal(p.per100.kcal, 81);
  assert.equal(p.per100.fibre, null);
  assert.equal(p.nutriScore, 'a');
  assert.equal(p.vegan, true);
  assert.equal(p.url, 'https://world.openfoodfacts.org/product/5000157024671');
});

test('normalizeProduct: drops records with no name or a bad barcode, and odd image hosts', () => {
  assert.equal(normalizeProduct({ ...rawBeans, product_name: '' }), null);
  assert.equal(normalizeProduct({ ...rawBeans, code: 'abc' }), null);
  assert.equal(normalizeProduct(null), null);
  assert.equal(normalizeProduct({ ...rawBeans, image_front_small_url: 'https://evil.example/x.jpg' })!.image, null);
});

test('cleanBarcode: accepts spaced or dashed EANs only', () => {
  assert.equal(cleanBarcode('5 000157 024671'), '5000157024671');
  assert.equal(cleanBarcode('50-00-1570'), '50001570');
  assert.equal(cleanBarcode('1234'), null);
  assert.equal(cleanBarcode('beans'), null);
});

test('trafficLight: uses UK per-100g thresholds', () => {
  assert.equal(trafficLight('sugars', 4.7), 'low');
  assert.equal(trafficLight('sugars', 10), 'medium');
  assert.equal(trafficLight('salt', 1.6), 'high');
  assert.equal(trafficLight('fat', null), null);
});

test('productBreaks: declared allergens rule out diets', () => {
  const cheese = product({ name: 'Mature cheddar', allergens: ['milk'], vegan: null, vegetarian: null, ingredients: '' });
  assert.deepEqual(productBreaks(cheese, ['dairy-free', 'vegan', 'gluten-free']), ['dairy-free', 'vegan']);
});

test('productBreaks: Open Food Facts saying non-vegetarian counts', () => {
  const p = product({ name: 'Gravy granules', vegetarian: false, vegan: false, ingredients: 'flavourings' });
  assert.deepEqual(productBreaks(p, ['vegetarian']), ['vegetarian']);
});

test('productBreaks: falls back to ingredient words', () => {
  const p = product({ name: 'Pasta bake sauce', vegan: null, vegetarian: null, ingredients: 'tomato, wheat flour, bacon (5%)' });
  assert.deepEqual(productBreaks(p, ['vegetarian', 'gluten-free', 'nut-free']), ['vegetarian', 'gluten-free']);
});

test('productBreaks: a vegan-analysed product is not flagged by a stray word', () => {
  const p = product({ ingredients: 'beans, coconut milk, salt', vegan: true });
  assert.deepEqual(productBreaks(p, ['vegan', 'dairy-free']), []);
});

test('productClashes: names the household and each person, with "may contain" notes', () => {
  const p = product({ name: 'Choc cookies', allergens: ['gluten', 'milk'], traces: ['nuts'], vegan: false, ingredients: 'wheat flour, chocolate' });
  const clashes = productClashes(p, { diets: [], avoid: ['chocolate'] }, [
    { id: 'a', name: 'Sam', diets: ['nut-free'] },
    { id: 'b', name: 'Jo', diets: ['gluten-free'] },
    { id: 'c', name: 'Pat' },
  ]);
  assert.deepEqual(clashes, [
    { name: 'Household', reasons: ['avoids chocolate'] },
    { name: 'Sam', reasons: ['may contain nuts'] },
    { name: 'Jo', reasons: ['gluten-free'] },
  ]);
});

test('productClashes: a product that suits everyone has none', () => {
  assert.deepEqual(productClashes(product(), { diets: ['vegan'], avoid: [] }, [{ id: 'a', name: 'Sam', diets: ['nut-free'] }]), []);
});

const fakeFetch = (body: unknown, status = 200) => {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
};

test('server byBarcode: fetches once, then serves from cache', async () => {
  const { f, calls } = fakeFetch({ status: 1, product: rawBeans });
  const ff = createFoodFacts(f);
  assert.equal((await ff.byBarcode('5000157024671'))?.name, 'Baked Beanz');
  await ff.byBarcode('5000157024671');
  assert.equal(calls.length, 1);
  assert.match(calls[0], /api\/v2\/product\/5000157024671/);
});

test('server byBarcode: unknown products and bad codes give null', async () => {
  const { f } = fakeFetch({ status: 0 }, 404);
  const ff = createFoodFacts(f);
  assert.equal(await ff.byBarcode('5000157024671'), null);
  assert.equal(await ff.byBarcode('nope'), null);
});

test('server search: limits to UK, strips query syntax and de-duplicates', async () => {
  const { f, calls } = fakeFetch({ hits: [rawBeans, rawBeans, { code: '1', product_name: 'x' }] });
  const ff = createFoodFacts(f);
  const found = await ff.search('baked "beans" (tin)');
  assert.equal(found.length, 1);
  const q = decodeURIComponent(new URL(calls[0]).searchParams.get('q')!);
  assert.equal(q, 'baked beans tin countries:"en:united-kingdom"');
});

test('server search: errors from the database are thrown for the route to report', async () => {
  const { f } = fakeFetch({}, 503);
  await assert.rejects(createFoodFacts(f).search('beans'));
});

test('server search: complete records come before bare ones', async () => {
  const bare = { code: '00000001', product_name: 'Baked beans', brands: ['xx:heinz'] };
  const { f } = fakeFetch({ hits: [bare, rawBeans] });
  const found = await createFoodFacts(f).search('beans');
  assert.deepEqual(found.map((p) => p.barcode), ['5000157024671', '00000001']);
  assert.equal(found[1].brand, 'Heinz');
});

test('normalizeProduct: brand tags get capitals and apostrophes back', () => {
  assert.equal(normalizeProduct({ ...rawBeans, brands: ['xx:sainsbury-s'] })!.brand, "Sainsbury's");
  assert.equal(normalizeProduct({ ...rawBeans, brands: 'M&S Food' })!.brand, 'M&S Food');
});
