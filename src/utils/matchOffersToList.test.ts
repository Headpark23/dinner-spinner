import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchOffersToList,
  formatGBP,
  formatPlatformList,
  formatUkExpiryDate,
} from './matchOffersToList.js';

test('matches shopping list items case-insensitively with partial keywords', () => {
  const list = [
    { id: '1', name: '500g Spaghetti', checked: false },
    { id: '2', name: 'Mature CHEDDAR cheese', checked: true },
    { id: '3', name: 'Spring onions', checked: false },
  ];

  const result = matchOffersToList(list);

  assert.equal(result.matchedItems.length, 2);
  assert.ok(result.matchesByItemId['1']);
  assert.equal(result.matchesByItemId['1'][0].platform, 'shopmium');
  assert.ok(result.matchesByItemId['2']);
  assert.equal(result.matchesByItemId['2'][0].platform, 'checkoutsmart');
  assert.equal(result.matchesByItemId['3'], undefined);
  assert.equal(result.totalPotentialSavings, 2.25);
  assert.equal(result.checkedMatchedItems.length, 1);
  assert.equal(result.checkedPotentialSavings, 1.25);
  assert.deepEqual(result.checkedPlatformNames, ['CheckoutSmart']);
});

test('deduplicates identical offer IDs when computing totalPotentialSavings', () => {
  const list = [
    { id: '1', name: 'Spaghetti', checked: true },
    { id: '2', name: 'Penne pasta', checked: true },
  ];

  const result = matchOffersToList(list);

  assert.equal(result.matchedItems.length, 2);
  assert.equal(result.totalPotentialSavings, 1.0);
  assert.equal(result.checkedPotentialSavings, 1.0);
  assert.deepEqual(result.checkedPlatformNames, ['Shopmium']);
});

test('handles empty list safely', () => {
  const result = matchOffersToList([]);
  assert.equal(result.matchedItems.length, 0);
  assert.equal(result.totalPotentialSavings, 0);
  assert.equal(result.checkedMatchedItems.length, 0);
  assert.equal(result.checkedPotentialSavings, 0);
  assert.deepEqual(result.checkedPlatformNames, []);
});

test('formats GBP, platform lists, and UK expiry dates cleanly', () => {
  assert.equal(formatGBP(1), '£1.00');
  assert.equal(formatGBP(2.75), '£2.75');
  assert.equal(formatPlatformList(['Shopmium']), 'Shopmium');
  assert.equal(formatPlatformList(['Shopmium', 'CheckoutSmart']), 'Shopmium & CheckoutSmart');
  assert.equal(
    formatPlatformList(['Shopmium', 'CheckoutSmart', 'JamDoughnut']),
    'Shopmium, CheckoutSmart & JamDoughnut'
  );
  assert.equal(formatUkExpiryDate('2027-01-31'), '31 Jan 2027');
});
