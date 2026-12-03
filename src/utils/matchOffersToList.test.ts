import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchOffersToList,
  formatGBP,
  formatPlatformList,
  formatUkExpiryDate,
} from './matchOffersToList.js';
import {
  AFFILIATE_PLATFORMS,
  buildAndroidIntentUrl,
  getPlatformLinkProps,
} from '../config/affiliateConfig.js';

test('matches only shopping items that identify the offer brand, variant, and pack size', () => {
  const list = [
    { id: '1', name: 'Napolina Bronze Die Spaghetti', quantity: '500g', checked: false },
    { id: '2', name: 'Cathedral City Mature CHEDDAR', quantity: '350g', checked: true },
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

test('does not confirm generic or wrong-variant cashback matches', () => {
  const list = [
    { id: 'beans', name: 'Black Beans', quantity: '400g tin', checked: false },
    { id: 'microwave-rice', name: 'Microwave Rice', quantity: '500g', checked: false },
    { id: 'wrong-pack', name: 'Tilda Pure Basmati Rice', quantity: '250g', checked: false },
  ];

  const result = matchOffersToList(list);

  assert.equal(result.matchedItems.length, 0);
  assert.equal(result.totalPotentialSavings, 0);
  assert.deepEqual(result.matchesByItemId, {});
});

test('confirms a genuine cashback match with the accepted variant and pack size', () => {
  const result = matchOffersToList([
    { id: 'rice', name: 'Tilda Pure Basmati Rice', quantity: '500g', checked: false },
  ]);

  assert.equal(result.matchedItems.length, 1);
  assert.equal(result.matchesByItemId.rice[0].productName, 'Tilda Pure Basmati Rice 500g');
  assert.equal(result.totalPotentialSavings, 0.85);
});

test('deduplicates identical offer IDs when computing totalPotentialSavings', () => {
  const list = [
    { id: '1', name: 'Napolina Spaghetti', quantity: '500g', checked: true },
    { id: '2', name: 'Napolina Penne', quantity: '500g', checked: true },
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

test('builds Android intent:// deep links with web fallback and keeps HTTPS Universal Links on iOS/desktop', () => {
  const androidUa = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36';
  const iosUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

  const shopmiumAndroid = getPlatformLinkProps(AFFILIATE_PLATFORMS.shopmium, androidUa);
  assert.ok(shopmiumAndroid.href.startsWith('intent://www.shopmium.com/'));
  assert.ok(shopmiumAndroid.href.includes('package=com.shopmium'));
  assert.ok(shopmiumAndroid.href.includes('S.browser_fallback_url=https%3A%2F%2Fwww.shopmium.com'));
  assert.equal(shopmiumAndroid.target, undefined);
  assert.equal(shopmiumAndroid.rel, 'noopener noreferrer sponsored');

  const checkoutAndroid = buildAndroidIntentUrl(
    AFFILIATE_PLATFORMS.checkoutsmart.affiliateUrl,
    AFFILIATE_PLATFORMS.checkoutsmart.androidPackage
  );
  assert.ok(checkoutAndroid.includes('package=com.checkoutsmart.checkoutsmart'));

  const jamAndroid = buildAndroidIntentUrl(
    AFFILIATE_PLATFORMS.jamdoughnut.affiliateUrl,
    AFFILIATE_PLATFORMS.jamdoughnut.androidPackage
  );
  assert.ok(jamAndroid.includes('package=com.jamdoughnut.app'));

  const shopmiumIos = getPlatformLinkProps(AFFILIATE_PLATFORMS.shopmium, iosUa);
  assert.equal(shopmiumIos.href, AFFILIATE_PLATFORMS.shopmium.affiliateUrl);
  assert.equal(shopmiumIos.target, '_blank');
  assert.equal(shopmiumIos.rel, 'noopener noreferrer sponsored');
});
