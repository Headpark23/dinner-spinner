import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findPreShopCashbackNudges,
  matchOffersToList,
  matchReceiptToOffers,
  formatGBP,
  formatOfferReward,
  formatPlatformList,
  formatUkExpiryDate,
  type CashbackOffer,
} from './matchOffersToList.js';
import {
  AFFILIATE_PLATFORMS,
  ANY_RECEIPT_PLATFORMS,
  APP_ONLY_CASHBACK_PLATFORMS,
  buildAndroidIntentUrl,
  getPlatformLinkProps,
} from '../config/affiliateConfig.js';
import { isAllowedAffiliateUrl } from './deliveryDeals';
import { splitReceiptItems } from './storeCupboard';
import {
  parseCheckoutSmartDealsHtml,
  parseShopmiumDetailHtml,
  parseShopmiumIndexHtml,
} from '../server/cashbackFeed';

const LIVE_FIXTURE_OFFERS: CashbackOffer[] = [
  {
    id: 'cs-41244',
    productName: 'Cawston Press beetroot&ginger shots 500ml',
    validProducts: ['Cawston Press beetroot & ginger shots 500ml'],
    cashbackAmount: 2.5,
    rewardLabel: '£2.50',
    platform: 'checkoutsmart',
    validSupermarkets: ['Tesco'],
    expiryDate: '2027-01-31',
    notes: '1 claim per account. Excludes Tesco Express.',
    offerUrl: 'https://checkoutsmart.com/deals',
  },
  {
    id: 'sm-64238',
    productName: 'Arla Big Milk vitamin enriched 1yr+',
    validProducts: ['Arla Big Milk 250ml'],
    cashbackAmount: 0.85,
    rewardLabel: '50% off (up to £0.85)',
    platform: 'shopmium',
    validSupermarkets: ["Sainsbury's", 'Asda', 'Morrisons', 'Ocado'],
    expiryDate: '2027-01-31',
    notes: '50% cashback on 1 product.',
    offerUrl: 'https://offers.shopmium.com/uk/n/arla-big-milk-vitamin-enriched-1yr-2',
  },
  {
    id: 'sm-64330',
    productName: 'PG Tips 80 Tea Bags',
    validProducts: ['PG Tips 80 x Original Black Tea Bags 250g'],
    cashbackAmount: 1.0,
    rewardLabel: '£1.00',
    platform: 'shopmium',
    validSupermarkets: ['Tesco', "Sainsbury's", 'Asda', 'Morrisons', 'Waitrose', 'Co-op'],
    expiryDate: '2026-12-01',
    notes: 'Try 1 product for £1.00.',
    offerUrl: 'https://offers.shopmium.com/uk/n/pg-tips-80-tea-bags',
  },
];

test('never falls back to static sample data when no live offers are supplied', () => {
  const result = matchOffersToList([
    { id: '1', name: 'Napolina Bronze Die Spaghetti', quantity: '500g', checked: true },
    { id: '2', name: 'Cathedral City Mature Cheddar', quantity: '350g', checked: true },
  ]);

  assert.equal(result.matchedItems.length, 0);
  assert.equal(result.totalPotentialSavings, 0);
  assert.deepEqual(result.matchesByItemId, {});
});

test('matches only exact brand, product, pack size, store, and non-expired live offers', () => {
  const receipt = [
    { id: 'r1', name: 'Cawston Press Beetroot & Ginger Shots', packSize: '500ml', quantity: '500ml' },
    { id: 'r2', name: 'Cawston Press Beetroot & Ginger Shots', packSize: '250ml', quantity: '250ml' },
    { id: 'r3', name: 'Beetroot & Ginger Shots 500ml', quantity: '500ml' },
    { id: 'r4', name: 'Arla Big Milk 250ml', quantity: '250ml' }, // Not valid at Tesco
    { id: 'r5', name: 'PG Tips 80 Original Black Tea Bags 250g', quantity: '250g' }, // Expired on 2026-12-04
    { id: 'r6', name: 'Cawston Press Beetroot & Ginger Shots 500ml REDUCED TO CLEAR', quantity: '500ml' },
  ];

  const tescoResult = matchReceiptToOffers(receipt, LIVE_FIXTURE_OFFERS, {
    storeName: 'Tesco Extra',
    receiptDate: '2026-12-04',
  });

  assert.equal(tescoResult.matchedItems.length, 1);
  assert.equal(tescoResult.matchedItems[0].item.id, 'r1');
  assert.equal(tescoResult.matchedItems[0].bestOffer.id, 'cs-41244');
  assert.equal(tescoResult.totalPotentialSavings, 2.5);
  assert.deepEqual(tescoResult.matchedPlatformNames, ['CheckoutSmart']);

  // Respects explicit Tesco Express exclusion in notes
  const expressResult = matchReceiptToOffers([receipt[0]], LIVE_FIXTURE_OFFERS, {
    storeName: 'Tesco Express',
    receiptDate: '2026-12-04',
  });
  assert.equal(expressResult.matchedItems.length, 0);

  // Valid at Sainsbury's for Arla Big Milk 250ml, rejects 1L pack size
  const sainsburysResult = matchReceiptToOffers(
    [
      { id: 's1', name: 'Arla Big Milk 250ml', quantity: '250ml' },
      { id: 's2', name: 'Arla Big Milk 1L', quantity: '1L' },
      { id: 's3', name: 'Arla Cravendale Whole Milk 250ml', quantity: '250ml' },
    ],
    LIVE_FIXTURE_OFFERS,
    { storeName: "Sainsbury's", receiptDate: '2026-12-04' }
  );
  assert.equal(sainsburysResult.matchedItems.length, 1);
  assert.equal(sainsburysResult.matchedItems[0].item.id, 's1');
  assert.equal(sainsburysResult.totalPotentialSavings, 0.85);
});

test('deduplicates identical offer IDs when computing totalPotentialSavings', () => {
  const result = matchReceiptToOffers(
    [
      { id: '1', name: 'Cawston Press Beetroot and Ginger Shots 500ml' },
      { id: '2', name: 'Cawston Press Beetroot & Ginger Shots 0.5L' },
    ],
    LIVE_FIXTURE_OFFERS,
    { storeName: 'Tesco', receiptDate: '2026-12-04' }
  );

  assert.equal(result.matchedItems.length, 2);
  assert.equal(result.totalPotentialSavings, 2.5);
});

test('parses CheckoutSmart and Shopmium live HTML accurately', () => {
  const csHtml = `
    <div id="deals">
      <div class="deal" id="deal_99123">
        <div class="left_column"><div class="main-image"><img src="https://cdn5.checkoutsmart.com/products/test.jpg"></div></div>
        <div class="right_column">
          <span class="reward-top-text"></span>
          <span class="reward-text">£1.50</span>
          <div class="time-left-text"><p>4 days</p></div>
          <div class="claims-left-text"><p>1 claim</p></div>
        </div>
        <div class="title-text">Mutti Polpa Chopped Tomatoes 400g</div>
        <div class="hidden-content">
          <div class="retailer">Tesco, Tesco.com</div>
          <div class="retailer">Sainsbury's</div>
          <ul class="valid-product-list"><li>Mutti Polpa Finely Chopped Tomatoes 400g</li></ul>
          <p class="terms">- Find in the tinned aisle.</p>
        </div>
      </div>
    </div>
  `;
  const csOffers = parseCheckoutSmartDealsHtml(csHtml, new Date('2026-12-04T12:00:00Z'));
  assert.equal(csOffers.length, 1);
  assert.equal(csOffers[0].id, 'cs-99123');
  assert.equal(csOffers[0].cashbackAmount, 1.5);
  assert.equal(csOffers[0].expiryDate, '2026-12-08');
  assert.deepEqual(csOffers[0].validSupermarkets, ['Tesco', "Sainsbury's"]);
  assert.deepEqual(csOffers[0].validProducts, ['Mutti Polpa Finely Chopped Tomatoes 400g']);

  const smIndexHtml = `
    <div class="nodesFilterList-item" data-tab="tesco" data-tab-id="50">Tesco</div>
    <div class="nodesFilterList-item" data-tab="asda" data-tab-id="59">Asda</div>
    <li class="nodesListItem" data-offer-id="777" data-tab-id="50">
      <a href="https://offers.shopmium.com/uk/n/test-offer">
        <span class="offer-end">5d</span>
        <h3>Oatly Barista 1L</h3>
      </a>
    </li>
    <li class="nodesListItem" data-offer-id="777" data-tab-id="59">
      <a href="https://offers.shopmium.com/uk/n/test-offer"><h3>Oatly Barista 1L</h3></a>
    </li>
  `;
  const stubs = parseShopmiumIndexHtml(smIndexHtml, new Date('2026-12-04T12:00:00Z'));
  assert.equal(stubs.length, 1);
  assert.deepEqual(stubs[0].validSupermarkets, ['Tesco', 'Asda']);

  const smDetailHtml = `
    <div class="Offers-RebateLine"><span class="Offers-RebateLine--highlight">50% *</span> OFF £1.10</div>
    <h2>Offer terms and conditions</h2>
    <p>Offer '50% OFF': 50% cashback on 1 product. Offer valid from 01/12/2026 at 7:00 to 15/12/2026 at 23:59, at Tesco, Asda &amp; Waitrose ONLY. Eligible product(s) are as follows: - Oatly Barista Edition Oat Drink 1L (£2.20) This offer cannot be used with other promos.</p>
  `;
  const smOffer = parseShopmiumDetailHtml(stubs[0], smDetailHtml);
  assert.ok(smOffer);
  assert.equal(smOffer.id, 'sm-777');
  assert.equal(smOffer.cashbackAmount, 1.1);
  assert.equal(smOffer.rewardLabel, '50% off (up to £1.10)');
  assert.equal(smOffer.expiryDate, '2026-12-15');
  assert.deepEqual(smOffer.validSupermarkets, ['Tesco', 'Asda', 'Waitrose']);
  assert.deepEqual(smOffer.validProducts, ['Oatly Barista Edition Oat Drink 1L']);
});

test('splitReceiptItems routes items cleanly to fridge, cupboard, and freezer', () => {
  const split = splitReceiptItems([
    { name: 'British Chicken Breast 500g', category: 'Meat & Fish', storageLocation: 'fridge' },
    { name: 'Mutti Chopped Tomatoes 400g', category: 'Cupboard & Grains', storageLocation: 'cupboard' },
    { name: 'Birds Eye Garden Peas 800g', category: 'Frozen', storageLocation: 'freezer' },
    { name: 'Ben & Jerrys Cookie Dough Ice Cream 465ml', category: 'Snacks' },
    { name: 'Filippo Berio Olive Oil 500ml', category: 'Other' },
  ]);

  assert.deepEqual(split.fridge.map((x) => x.name), ['British Chicken Breast 500g']);
  assert.deepEqual(split.cupboard.map((x) => x.name), ['Mutti Chopped Tomatoes 400g', 'Filippo Berio Olive Oil 500ml']);
  assert.deepEqual(split.freezer.map((x) => x.name), [
    'Birds Eye Garden Peas 800g',
    'Ben & Jerrys Cookie Dough Ice Cream 465ml',
  ]);
});

test('formats GBP, reward labels, platform lists, and UK expiry dates cleanly', () => {
  assert.equal(formatGBP(1), '£1.00');
  assert.equal(formatGBP(2.75), '£2.75');
  assert.equal(formatOfferReward(LIVE_FIXTURE_OFFERS[1]), '50% off (up to £0.85)');
  assert.equal(formatPlatformList(['Shopmium']), 'Shopmium');
  assert.equal(formatPlatformList(['Shopmium', 'CheckoutSmart']), 'Shopmium & CheckoutSmart');
  assert.equal(formatUkExpiryDate('2027-01-31'), '31 Jan 2027');
});

test('configures all 8 UK cashback affiliate platforms with allowlisted URLs and mobile deep links', () => {
  assert.equal(Object.keys(AFFILIATE_PLATFORMS).length, 8);
  assert.equal(ANY_RECEIPT_PLATFORMS.length, 2);
  assert.equal(APP_ONLY_CASHBACK_PLATFORMS.length, 4);

  for (const platform of Object.values(AFFILIATE_PLATFORMS)) {
    assert.ok(isAllowedAffiliateUrl(platform.affiliateUrl), `Allowlist should permit ${platform.affiliateUrl}`);
  }

  const androidUa = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36';
  const iosUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

  const shopmiumAndroid = getPlatformLinkProps(AFFILIATE_PLATFORMS.shopmium, androidUa);
  assert.ok(shopmiumAndroid.href.startsWith('intent://www.shopmium.com/'));
  assert.ok(shopmiumAndroid.href.includes('package=com.shopmium'));
  assert.equal(shopmiumAndroid.target, undefined);
  assert.equal(shopmiumAndroid.rel, 'noopener noreferrer sponsored');

  const trackedIos = getPlatformLinkProps(AFFILIATE_PLATFORMS.checkoutsmart, iosUa, { trackClicks: true });
  assert.ok(trackedIos.href.startsWith('/api/deals/click?'));
  assert.ok(trackedIos.href.includes('provider=checkoutsmart'));
  assert.equal(trackedIos.target, '_blank');

  const greenjinnAndroid = buildAndroidIntentUrl(
    AFFILIATE_PLATFORMS.greenjinn.affiliateUrl,
    AFFILIATE_PLATFORMS.greenjinn.androidPackage
  );
  assert.ok(greenjinnAndroid.includes('package=com.greenjinn.greenjinn'));
});

test('findPreShopCashbackNudges suggests exact-category cashback brands and never nudges baby formula, chocolate, plant milk, pet food, or derived products', () => {
  const extendedOffers: CashbackOffer[] = [
    ...LIVE_FIXTURE_OFFERS,
    {
      id: 'sm-dairy-milk',
      productName: 'Arla Cravendale Semi Skimmed Milk 2L',
      validProducts: ['Arla Cravendale Semi Skimmed Milk 2L'],
      cashbackAmount: 0.75,
      rewardLabel: '£0.75',
      platform: 'shopmium',
      validSupermarkets: ['Tesco', "Sainsbury's"],
      expiryDate: '2027-01-31',
      notes: '1 claim per account.',
    },
    {
      id: 'sm-baby-formula',
      productName: 'Aptamil 2 Follow On Baby Formula Milk 800g',
      validProducts: ['Aptamil 2 Follow On Milk 800g'],
      cashbackAmount: 3.0,
      rewardLabel: '£3.00',
      platform: 'shopmium',
      validSupermarkets: ['Tesco', 'Boots'],
      expiryDate: '2027-01-31',
      notes: 'Follow on milk for 6-12 months.',
    },
    {
      id: 'sm-choc-milk',
      productName: 'Cadbury Dairy Milk 110g',
      validProducts: ['Cadbury Dairy Milk Chocolate Bar 110g'],
      cashbackAmount: 1.0,
      rewardLabel: '£1.00',
      platform: 'checkoutsmart',
      validSupermarkets: ['Tesco'],
      expiryDate: '2027-01-31',
      notes: '1 claim per account.',
    },
    {
      id: 'sm-oat-milk',
      productName: 'Oatly Barista Edition Oat Milk 1L',
      validProducts: ['Oatly Barista Edition Oat Milk 1L'],
      cashbackAmount: 1.1,
      rewardLabel: '£1.10',
      platform: 'shopmium',
      validSupermarkets: ['Tesco', 'Asda'],
      expiryDate: '2027-01-31',
      notes: 'Plant-based oat drink.',
    },
    {
      id: 'cs-zero-sugar',
      productName: 'Pepsi Max Zero Sugar 2L',
      validProducts: ['Pepsi Max Zero Sugar Cola 2L'],
      cashbackAmount: 1.0,
      rewardLabel: '£1.00',
      platform: 'checkoutsmart',
      validSupermarkets: ['Tesco'],
      expiryDate: '2027-01-31',
      notes: 'No added sugar.',
    },
    {
      id: 'cs-baked-beans',
      productName: 'Heinz Baked Beans in Tomato Sauce 415g',
      validProducts: ['Heinz Baked Beans in Tomato Sauce 415g'],
      cashbackAmount: 0.5,
      rewardLabel: '£0.50',
      platform: 'checkoutsmart',
      validSupermarkets: ['Tesco'],
      expiryDate: '2027-01-31',
      notes: '1 claim.',
    },
    {
      id: 'cs-peanut-butter',
      productName: 'Pip & Nut Smooth Peanut Butter 300g',
      validProducts: ['Pip & Nut Smooth Peanut Butter 300g'],
      cashbackAmount: 1.25,
      rewardLabel: '£1.25',
      platform: 'checkoutsmart',
      validSupermarkets: ["Sainsbury's"],
      expiryDate: '2027-01-31',
      notes: '1 claim.',
    },
    {
      id: 'cs-cat-chicken',
      productName: 'Whiskas Chicken Cat Food 12x85g',
      validProducts: ['Whiskas Poultry Selection Chicken Cat Food 12x85g'],
      cashbackAmount: 2.0,
      rewardLabel: '£2.00',
      platform: 'checkoutsmart',
      validSupermarkets: ['Tesco'],
      expiryDate: '2027-01-31',
      notes: 'For adult cats.',
    },
    {
      id: 'cs-chicken-stock',
      productName: 'Knorr Chicken Stock Pots 4x28g',
      validProducts: ['Knorr Chicken Stock Pots 4x28g'],
      cashbackAmount: 0.75,
      rewardLabel: '£0.75',
      platform: 'checkoutsmart',
      validSupermarkets: ['Tesco'],
      expiryDate: '2027-01-31',
      notes: '1 claim.',
    },
  ];

  const list = [
    { id: 'g1', name: 'Milk', checked: false }, // Must match ONLY standard dairy milk, NEVER baby formula / toddler 1yr+ / chocolate / oat milk
    { id: 'g2', name: 'Whole milk', checked: false }, // Must NOT match semi skimmed milk
    { id: 'g3', name: 'Yeo Valley milk', checked: false }, // Different brand: must NOT nudge to Arla
    { id: 'g4', name: 'Tea bags', checked: false }, // Only matching offer (PG Tips) expired on 2026-12-01
    { id: 'g5', name: 'Cawston Press Beetroot & Ginger Shots 500ml', checked: false }, // Already exact match
    { id: 'g6', name: 'Milk', checked: true }, // Already ticked off
    { id: 'g7', name: 'Baby formula milk', checked: false }, // Explicit baby formula request -> matches Aptamil
    { id: 'g8', name: 'Oat milk', checked: false }, // Explicit oat milk request -> matches Oatly
    { id: 'g9', name: 'Sugar', checked: false }, // Must NOT match Zero Sugar cola
    { id: 'g10', name: 'Tomatoes', checked: false }, // Must NOT match Baked Beans in Tomato Sauce
    { id: 'g11', name: 'Butter', checked: false }, // Must NOT match Peanut Butter
    { id: 'g12', name: 'Chicken', checked: false }, // Must NOT match Cat Food or Chicken Stock Pots
  ];

  const exact = matchOffersToList(list, extendedOffers, { receiptDate: '2026-12-04' });
  const nudges = findPreShopCashbackNudges(list, extendedOffers, {
    referenceDate: '2026-12-04',
    exactMatchesByItemId: exact.matchesByItemId,
  });

  // Generic "Milk" ONLY nudges to standard dairy milk
  assert.deepEqual(
    nudges.nudgesByItemId['g1']?.map((o) => o.id),
    ['sm-dairy-milk']
  );
  // Explicit requests match their exact category
  assert.deepEqual(
    nudges.nudgesByItemId['g7']?.map((o) => o.id),
    ['sm-baby-formula']
  );
  assert.deepEqual(
    nudges.nudgesByItemId['g8']?.map((o) => o.id),
    ['sm-oat-milk']
  );

  // Every mismatch is cleanly rejected
  for (const rejectedId of ['g2', 'g3', 'g4', 'g5', 'g6', 'g9', 'g10', 'g11', 'g12']) {
    assert.equal(nudges.nudgesByItemId[rejectedId], undefined, `Expected ${rejectedId} to have no nudge`);
  }
  assert.equal(nudges.nudgedItems.length, 3);
  assert.equal(nudges.totalPotentialNudgeSavings, 4.85);
});
