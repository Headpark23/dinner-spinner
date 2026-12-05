import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileStore } from '../server/store';
import {
  buildOwnerStatsSnapshot,
  createTelemetryTracker,
  normalizeRouteGroup,
  probeAffiliateUrl,
  verifyOwnerSecret,
} from '../server/ownerStats';

test('verifyOwnerSecret performs exact match and rejects empty or mismatched secrets', () => {
  assert.equal(verifyOwnerSecret('super-secret-123', 'super-secret-123'), true);
  assert.equal(verifyOwnerSecret('wrong-secret-123', 'super-secret-123'), false);
  assert.equal(verifyOwnerSecret('', 'super-secret-123'), false);
  assert.equal(verifyOwnerSecret('super-secret-123', ''), false);
  assert.equal(verifyOwnerSecret(undefined, 'super-secret-123'), false);
});

test('normalizeRouteGroup groups dynamic paths and strips query strings cleanly', () => {
  assert.equal(normalizeRouteGroup('/api/deals/click?provider=shopmium'), '/api/deals/click');
  assert.equal(normalizeRouteGroup('/api/shared/recipes/ops'), '/api/shared/recipes');
  assert.equal(normalizeRouteGroup('/api/deals/pins/pin_12345'), '/api/deals/pins/:id');
  assert.equal(normalizeRouteGroup('/spinner'), 'page');
});

test('probeAffiliateUrl handles 200 OK, 405 HEAD -> 200 GET fallback, 403 warn, 404 broken, and network failure', async () => {
  const okFetch = (async () => new Response('', { status: 200 })) as unknown as typeof fetch;
  const okRes = await probeAffiliateUrl('https://www.shopmium.com/uk', okFetch);
  assert.equal(okRes.status, 'ok');
  assert.equal(okRes.httpStatus, 200);

  let methods: string[] = [];
  const head405Fetch = (async (_url: string, init?: RequestInit) => {
    methods.push(String(init?.method || 'GET'));
    return new Response('', { status: init?.method === 'HEAD' ? 405 : 200 });
  }) as unknown as typeof fetch;
  const fallbackRes = await probeAffiliateUrl('https://checkoutsmart.com/deals', head405Fetch);
  assert.deepEqual(methods, ['HEAD', 'GET']);
  assert.equal(fallbackRes.status, 'ok');
  assert.equal(fallbackRes.httpStatus, 200);

  const warnFetch = (async () => new Response('', { status: 403 })) as unknown as typeof fetch;
  const warnRes = await probeAffiliateUrl('https://www.quidco.com/clicksnap/', warnFetch);
  assert.equal(warnRes.status, 'warn');
  assert.equal(warnRes.httpStatus, 403);

  const brokenFetch = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
  const brokenRes = await probeAffiliateUrl('https://example.com/missing', brokenFetch);
  assert.equal(brokenRes.status, 'broken');
  assert.equal(brokenRes.httpStatus, 404);

  const errorFetch = (async () => {
    throw new Error('ECONNREFUSED');
  }) as unknown as typeof fetch;
  const errRes = await probeAffiliateUrl('https://example.com/down', errorFetch);
  assert.equal(errRes.status, 'broken');
  assert.equal(errRes.httpStatus, null);
  assert.ok(errRes.error?.includes('ECONNREFUSED'));
});

test('buildOwnerStatsSnapshot aggregates users, plans, hits, affiliate clicks, and link health accurately', async () => {
  const store = createFileStore(null);
  const now = new Date('2026-12-05T12:00:00Z');

  await store.put('h_owner0000001', {
    keyHash: 'hash1',
    createdAt: '2026-12-01T10:00:00Z',
    snapshotAt: '2026-12-05T11:00:00Z',
    google: [{ name: 'Owner', email: 'owner@example.com' }],
    shopping: { version: 1, items: [{ id: '1', name: 'Milk', checked: false } as any] },
    fridge: { version: 1, seeded: true, items: [{ id: 'f1', name: 'Eggs' }] },
    cookLog: [{ date: '2026-12-04T19:00:00Z' }, { date: '2026-12-05T18:00:00Z' }],
    push: [{ endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } } as any],
    billing: { plan: 'free', status: 'free', aiUsage: { month: '2026-12', scans: 4 } },
  });

  await store.put('h_pro000000002', {
    keyHash: 'hash2',
    createdAt: '2026-11-01T10:00:00Z',
    snapshotAt: '2026-12-03T10:00:00Z',
    shopping: { version: 1, items: [] },
    billing: {
      plan: 'pro',
      status: 'active',
      interval: 'annual',
      aiUsage: { month: '2026-12', scans: 2 },
    },
  });

  await store.putUser('a'.repeat(64), {
    householdId: 'h_owner0000001',
    email: 'owner@example.com',
    name: 'Owner',
  });

  const tracker = createTelemetryTracker(() => store);
  tracker.recordHit('/api/cashback/offers', 200, now);
  tracker.recordHit('/api/cashback/offers', 200, now);
  tracker.recordHit('/api/pantry/analyze', 500, now);
  tracker.recordAffiliateClick('cashback', 'shopmium', now);
  tracker.recordAffiliateClick('cashback', 'shopmium', now);
  tracker.recordAffiliateClick('mealkit', 'gousto', now);
  await tracker.flush();

  const mockFetch = (async () => new Response('', { status: 200 })) as unknown as typeof fetch;

  const snap = await buildOwnerStatsSnapshot({
    store,
    telemetry: await tracker.getSnapshot(),
    uptimeSeconds: 120,
    authMode: 'owner-household',
    billingConfigured: true,
    configFlags: {
      gemini: true,
      stripe: true,
      redis: false,
      googleSignIn: true,
      webPush: true,
      awin: false,
      ownerAllowlist: true,
      ownerSecret: false,
    },
    cashbackSnapshot: {
      fetchedAt: '2026-12-05T11:50:00Z',
      offers: [{}, {}, {}],
      sources: [
        { platform: 'shopmium', ok: true, count: 2 },
        { platform: 'checkoutsmart', ok: true, count: 1 },
      ],
    },
    dealsSnapshot: {
      updatedAt: '2026-12-05T11:50:00Z',
      deals: [{} as any],
      liveCount: 0,
      liveConfigured: false,
    },
    runLiveProbes: true,
    forceRefreshProbes: true,
    fetchImpl: mockFetch,
    now,
    env: {
      PRO_OWNER_EMAILS: 'owner@example.com',
      VITE_AFFILIATE_SHOPMIUM_URL: 'https://www.shopmium.com/uk?ref=owner',
    },
  });

  assert.equal(snap.users.totalHouseholds, 2);
  assert.equal(snap.users.googleUsers, 1);
  assert.equal(snap.users.newHouseholds7d, 1);
  assert.equal(snap.users.activeHouseholds24h, 1);
  assert.equal(snap.users.activeHouseholds7d, 2);
  assert.equal(snap.users.plans.owner, 1);
  assert.equal(snap.users.plans.pro, 1);
  assert.equal(snap.users.monthlyAiScansTotal, 6);
  assert.equal(snap.users.totalDinnersCooked, 2);
  assert.equal(snap.users.pushEnabledHouseholds, 1);

  assert.equal(snap.traffic.totalHits, 3);
  assert.equal(snap.traffic.totalErrors, 1);
  assert.equal(snap.traffic.hitsToday, 3);
  assert.equal(snap.traffic.topRoutes[0].route, '/api/cashback/offers');
  assert.equal(snap.traffic.topRoutes[0].hits, 2);

  assert.equal(snap.affiliates.totalClicks, 3);
  assert.equal(snap.affiliates.clicksToday, 3);
  assert.equal(snap.affiliates.totalLinks, 11);
  assert.equal(snap.affiliates.healthyCount, 11);
  assert.equal(snap.affiliates.brokenCount, 0);
  const shopmium = snap.affiliates.links.find((l) => l.id === 'shopmium');
  assert.ok(shopmium);
  assert.equal(shopmium.configured, true);
  assert.equal(shopmium.clicks, 2);
  assert.equal(shopmium.probe.status, 'ok');
  const gousto = snap.affiliates.links.find((l) => l.id === 'gousto');
  assert.ok(gousto);
  assert.equal(gousto.clicks, 1);

  assert.equal(snap.feeds.cashback.totalOffers, 3);
  assert.equal(snap.feeds.deals.calendarCount, 1);
});
