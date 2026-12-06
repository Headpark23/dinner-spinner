import test from 'node:test';
import assert from 'node:assert/strict';
import { CHRISTMAS_DINNER_PACK, getOccasionPack } from '../data/occasions';
import {
  buildOccasionShoppingList,
  buildOccasionTimeline,
  calculateCentrepieceTiming,
  estimateCashbackStackGbp,
  formatDurationMins,
  formatMinutesToTime,
  parseTimeToMinutes,
  toShoppingInputs,
} from './occasionEngine';

test('Christmas Dinner pack contains 20 distinct researched chefs', () => {
  const pack = getOccasionPack('christmas');
  assert.equal(pack.id, 'christmas');
  assert.equal(pack.chefTips.length, 20);
  const uniqueChefs = new Set(pack.chefTips.map((t) => t.chef));
  assert.equal(uniqueChefs.size, 20);
});

test('time parsing and formatting handle valid and edge values cleanly', () => {
  assert.equal(parseTimeToMinutes('14:00'), 840);
  assert.equal(parseTimeToMinutes('09:15'), 555);
  assert.equal(parseTimeToMinutes('invalid'), 840);
  assert.equal(formatMinutesToTime(840), '14:00');
  assert.equal(formatMinutesToTime(65), '01:05');
  assert.equal(formatDurationMins(150), '2h 30m');
  assert.equal(formatDurationMins(45), '45m');
});

test('centrepiece weight and cook time scale with guest count', () => {
  const wholeTurkey = CHRISTMAS_DINNER_PACK.centrepieces.find((c) => c.id === 'whole-turkey')!;
  const small = calculateCentrepieceTiming(wholeTurkey, 4);
  const large = calculateCentrepieceTiming(wholeTurkey, 12);
  assert.ok(large.weightKg > small.weightKg);
  assert.ok(large.cookMins > small.cookMins);
  assert.equal(small.restMins, 60);
});

test('backwards timeline is sorted chronologically and ends at target serving time', () => {
  const { steps } = buildOccasionTimeline(CHRISTMAS_DINNER_PACK, 'whole-turkey', 6, '14:00');
  assert.ok(steps.length >= 8);
  for (let i = 1; i < steps.length; i++) {
    assert.ok(
      steps[i].minutesFromMidnight >= steps[i - 1].minutesFromMidnight,
      `Step ${steps[i].id} should not precede ${steps[i - 1].id}`
    );
  }
  assert.equal(steps[steps.length - 1].timeString, '14:00');
  assert.ok(steps.every((s) => /^\d{2}:\d{2}$/.test(s.timeString)));
  assert.ok(steps.every((s) => !s.title.includes('{') && !s.detail.includes('{')));
});

test('shopping list scales quantities, filters meat items for vegan centrepiece, and converts to ShoppingInput', () => {
  const turkeyShop = buildOccasionShoppingList(CHRISTMAS_DINNER_PACK, 'whole-turkey', 6);
  const bigTurkeyShop = buildOccasionShoppingList(CHRISTMAS_DINNER_PACK, 'whole-turkey', 12);
  assert.ok(bigTurkeyShop.estimatedTotalGbp > turkeyShop.estimatedTotalGbp);

  const veganShop = buildOccasionShoppingList(CHRISTMAS_DINNER_PACK, 'veg-wellington', 6);
  assert.ok(!veganShop.items.some((i) => i.id === 'shop-pigs-in-blankets'));
  assert.ok(!veganShop.items.some((i) => i.id === 'shop-streaky-bacon'));
  assert.ok(veganShop.items.some((i) => i.id === 'shop-vegan-stuffing'));

  const inputs = toShoppingInputs(turkeyShop.items);
  assert.equal(inputs.length, turkeyShop.items.length);
  assert.ok(inputs[0].name.includes('Free-Range Whole Turkey'));
});

test('cashback stack estimate scales positively with basket value', () => {
  const smallEst = estimateCashbackStackGbp(CHRISTMAS_DINNER_PACK, 60);
  const largeEst = estimateCashbackStackGbp(CHRISTMAS_DINNER_PACK, 160);
  assert.ok(smallEst > 10);
  assert.ok(largeEst > smallEst);
});
