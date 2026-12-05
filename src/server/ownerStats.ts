import crypto from 'crypto';
import { AFFILIATE_PLATFORMS, MEALKIT_AFFILIATES } from '../config/affiliateConfig.js';
import { isAllowedAffiliateUrl } from '../utils/deliveryDeals';
import { isOwnerHousehold, resolveEntitlement } from '../utils/billing';
import type { DealsSnapshot } from './dealsFeed';
import type { Household, OwnerTelemetryState, Store } from './store';

export interface AffiliateLinkHealth {
  id: string;
  name: string;
  category: 'cashback' | 'meal-kit';
  mode: string;
  envKey: string;
  configured: boolean;
  allowlisted: boolean;
  url: string;
  clicks: number;
  probe: {
    status: 'unchecked' | 'ok' | 'redirect' | 'warn' | 'broken';
    httpStatus: number | null;
    latencyMs: number | null;
    checkedAt: string | null;
    error?: string;
  };
}

export interface OwnerStatsSnapshot {
  generatedAt: string;
  authMode: 'owner-household' | 'owner-secret' | 'local-dev';
  server: {
    uptimeSeconds: number;
    storageBackend: 'file' | 'redis';
    nodeEnv: string;
    startedAt: string;
    configFlags: {
      gemini: boolean;
      stripe: boolean;
      redis: boolean;
      googleSignIn: boolean;
      webPush: boolean;
      awin: boolean;
      ownerAllowlist: boolean;
      ownerSecret: boolean;
    };
  };
  users: {
    totalHouseholds: number;
    googleUsers: number;
    newHouseholds7d: number;
    newHouseholds30d: number;
    activeHouseholds24h: number;
    activeHouseholds7d: number;
    activeHouseholds30d: number;
    pushEnabledHouseholds: number;
    pushSubscriptions: number;
    plans: {
      owner: number;
      pro: number;
      trialing: number;
      lifetime: number;
      free: number;
    };
    monthlyAiScansTotal: number;
    featureAdoption: {
      shopping: number;
      fridge: number;
      freezer: number;
      cookLog: number;
      takeaways: number;
      dealPins: number;
    };
    totalDinnersCooked: number;
    totalShoppingItems: number;
    recentHouseholds: Array<{
      idMasked: string;
      createdAt: string;
      lastActiveAt: string | null;
      plan: string;
      googleCount: number;
      dinnersCooked: number;
      aiScansThisMonth: number;
    }>;
  };
  traffic: {
    totalHits: number;
    totalErrors: number;
    errorRatePct: number;
    hitsToday: number;
    hitsLast7d: number;
    hitsLast30d: number;
    dailySeries: Array<{ date: string; hits: number; errors: number; affiliateClicks: number }>;
    topRoutes: Array<{ route: string; hits: number }>;
  };
  affiliates: {
    totalClicks: number;
    clicksToday: number;
    clicksLast7d: number;
    configuredCount: number;
    totalLinks: number;
    healthyCount: number;
    brokenCount: number;
    links: AffiliateLinkHealth[];
    clicksByChannel: Array<{ key: string; clicks: number }>;
  };
  feeds: {
    cashback: {
      fetchedAt: string | null;
      totalOffers: number;
      sources: Array<{ platform: string; ok: boolean; count: number; error?: string }>;
    };
    deals: {
      fetchedAt: string | null;
      liveCount: number;
      calendarCount: number;
      awinConfigured: boolean;
    };
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_STORED_DAYS = 45;

function utcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function normalizeRouteGroup(pathname: string): string {
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (!clean.startsWith('/api/')) return 'page';
  if (clean.startsWith('/api/shared/')) {
    const parts = clean.split('/');
    return parts.length >= 4 ? `/api/shared/${parts[3]}` : '/api/shared';
  }
  if (clean.startsWith('/api/deals/pins/')) return '/api/deals/pins/:id';
  return clean;
}

function emptyTelemetry(now = new Date()): OwnerTelemetryState {
  const iso = now.toISOString();
  return {
    startedAt: iso,
    totalHits: 0,
    totalErrors: 0,
    hitsByDay: {},
    errorsByDay: {},
    hitsByRoute: {},
    affiliateClicks: {},
    affiliateClicksByDay: {},
    lastUpdatedAt: iso,
  };
}

function pruneOldDays(map: Record<string, number>, now = new Date()): Record<string, number> {
  const cutoff = utcDayKey(new Date(now.getTime() - MAX_STORED_DAYS * DAY_MS));
  const out: Record<string, number> = {};
  for (const [day, count] of Object.entries(map)) {
    if (day >= cutoff && Number.isFinite(count) && count > 0) {
      out[day] = count;
    }
  }
  return out;
}

/**
 * In-memory + store-persisted telemetry recorder for API hits, errors, and affiliate clicks.
 * Batches writes so high traffic never slows down user requests.
 */
export function createTelemetryTracker(getStore: () => Store) {
  let state: OwnerTelemetryState = emptyTelemetry();
  let hydrated = false;
  let flushTimer: NodeJS.Timeout | null = null;
  const processStartedAt = Date.now();

  const hydrate = async (): Promise<OwnerTelemetryState> => {
    if (hydrated) return state;
    hydrated = true;
    try {
      const saved = await getStore().getTelemetry?.();
      if (saved && typeof saved === 'object') {
        state = {
          startedAt: saved.startedAt || state.startedAt,
          totalHits: (saved.totalHits || 0) + state.totalHits,
          totalErrors: (saved.totalErrors || 0) + state.totalErrors,
          hitsByDay: mergeCounts(saved.hitsByDay, state.hitsByDay),
          errorsByDay: mergeCounts(saved.errorsByDay, state.errorsByDay),
          hitsByRoute: mergeCounts(saved.hitsByRoute, state.hitsByRoute),
          affiliateClicks: mergeCounts(saved.affiliateClicks, state.affiliateClicks),
          affiliateClicksByDay: mergeCounts(saved.affiliateClicksByDay, state.affiliateClicksByDay),
          lastUpdatedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Non-fatal: keep in-memory telemetry.
    }
    return state;
  };

  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flush();
    }, 1500);
    if (typeof flushTimer.unref === 'function') flushTimer.unref();
  };

  const flush = async () => {
    try {
      await hydrate();
      const store = getStore();
      if (!store.putTelemetry) return;
      const now = new Date();
      state.hitsByDay = pruneOldDays(state.hitsByDay, now);
      state.errorsByDay = pruneOldDays(state.errorsByDay, now);
      state.affiliateClicksByDay = pruneOldDays(state.affiliateClicksByDay, now);
      state.lastUpdatedAt = now.toISOString();
      await store.putTelemetry({ ...state });
    } catch {
      // Non-fatal: telemetry never breaks app requests.
    }
  };

  return {
    recordHit(pathname: string, statusCode: number, now = new Date()) {
      const day = utcDayKey(now);
      const route = normalizeRouteGroup(pathname);
      state.totalHits += 1;
      state.hitsByDay[day] = (state.hitsByDay[day] || 0) + 1;
      state.hitsByRoute[route] = (state.hitsByRoute[route] || 0) + 1;
      if (statusCode >= 400) {
        state.totalErrors += 1;
        state.errorsByDay[day] = (state.errorsByDay[day] || 0) + 1;
      }
      state.lastUpdatedAt = now.toISOString();
      scheduleFlush();
    },
    recordAffiliateClick(channel: string, provider: string, now = new Date()) {
      const day = utcDayKey(now);
      const key = `${channel}:${provider}`;
      state.affiliateClicks[key] = (state.affiliateClicks[key] || 0) + 1;
      state.affiliateClicksByDay[day] = (state.affiliateClicksByDay[day] || 0) + 1;
      state.lastUpdatedAt = now.toISOString();
      scheduleFlush();
    },
    async getSnapshot(): Promise<OwnerTelemetryState> {
      await hydrate();
      return {
        ...state,
        hitsByDay: { ...state.hitsByDay },
        errorsByDay: { ...state.errorsByDay },
        hitsByRoute: { ...state.hitsByRoute },
        affiliateClicks: { ...state.affiliateClicks },
        affiliateClicksByDay: { ...state.affiliateClicksByDay },
      };
    },
    getUptimeSeconds(): number {
      return Math.max(0, Math.floor((Date.now() - processStartedAt) / 1000));
    },
    flush,
    resetForTests() {
      state = emptyTelemetry();
      hydrated = false;
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
    },
  };
}

function mergeCounts(
  a?: Record<string, number>,
  b?: Record<string, number>
): Record<string, number> {
  const out: Record<string, number> = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) {
    if (Number.isFinite(v)) out[k] = (out[k] || 0) + v;
  }
  return out;
}

export function verifyOwnerSecret(provided: string | undefined, expected: string | undefined): boolean {
  const p = String(provided || '').trim();
  const e = String(expected || '').trim();
  if (!p || !e) return false;
  const pBuf = Buffer.from(p, 'utf8');
  const eBuf = Buffer.from(e, 'utf8');
  if (pBuf.length !== eBuf.length) return false;
  return crypto.timingSafeEqual(pBuf, eBuf);
}

/**
 * List all configured affiliate & meal-kit partners with env-override status.
 */
export function listTrackedAffiliateLinks(env: NodeJS.ProcessEnv = process.env): Array<{
  id: string;
  name: string;
  category: 'cashback' | 'meal-kit';
  mode: string;
  envKey: string;
  configured: boolean;
  allowlisted: boolean;
  url: string;
}> {
  const cashbackLinks = Object.values(AFFILIATE_PLATFORMS).map((p) => {
    const override = String(env[p.envKey] || '').trim();
    const configured = override.startsWith('https://') || Boolean(p.affiliateConfigured);
    const url = override.startsWith('https://') ? override : p.affiliateUrl;
    return {
      id: p.id,
      name: p.name,
      category: 'cashback' as const,
      mode: p.mode,
      envKey: p.envKey,
      configured,
      allowlisted: isAllowedAffiliateUrl(url),
      url,
    };
  });

  const mealkitEnvKeys: Record<string, string> = {
    gousto: 'VITE_AFFILIATE_GOUSTO_URL',
    hellofresh: 'VITE_AFFILIATE_HELLOFRESH_URL',
    mindfulchef: 'VITE_AFFILIATE_MINDFULCHEF_URL',
  };

  const mealkitLinks = Object.values(MEALKIT_AFFILIATES).map((m) => {
    const envKey = mealkitEnvKeys[m.id] || `VITE_AFFILIATE_${m.id.toUpperCase()}_URL`;
    const override = String(env[envKey] || '').trim();
    const configured = override.startsWith('https://');
    const url = configured ? override : m.affiliateUrl;
    return {
      id: m.id,
      name: m.name,
      category: 'meal-kit' as const,
      mode: 'meal-kit',
      envKey,
      configured,
      allowlisted: isAllowedAffiliateUrl(url),
      url,
    };
  });

  return [...cashbackLinks, ...mealkitLinks];
}

const probeCache = new Map<
  string,
  { checkedAtMs: number; probe: AffiliateLinkHealth['probe'] }
>();
const PROBE_CACHE_TTL_MS = 10 * 60 * 1000;

export async function probeAffiliateUrl(
  url: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 5000
): Promise<AffiliateLinkHealth['probe']> {
  const checkedAt = new Date().toISOString();
  const started = Date.now();

  const tryMethod = async (method: 'HEAD' | 'GET') => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchImpl(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'DinnerSpinner-LinkHealth/1.0 (+https://dinnerspinner.app)',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let res = await tryMethod('HEAD');
    // Many UK retail/affiliate hosts reject HEAD with 403/405/501 — retry with GET.
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await tryMethod('GET');
    }
    const latencyMs = Date.now() - started;
    if (res.status >= 200 && res.status < 300) {
      return { status: 'ok', httpStatus: res.status, latencyMs, checkedAt };
    }
    if (res.status >= 300 && res.status < 400) {
      return { status: 'redirect', httpStatus: res.status, latencyMs, checkedAt };
    }
    // 403/429 from bot-shielded retail sites (e.g. Cloudflare) is a warning rather than a dead 404/5xx.
    if (res.status === 403 || res.status === 429) {
      return {
        status: 'warn',
        httpStatus: res.status,
        latencyMs,
        checkedAt,
        error: `HTTP ${res.status} (bot protection / rate limit)`,
      };
    }
    return {
      status: 'broken',
      httpStatus: res.status,
      latencyMs,
      checkedAt,
      error: `HTTP ${res.status}`,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    const msg = err?.name === 'AbortError' ? `Timed out after ${timeoutMs}ms` : String(err?.message || 'Network error');
    return {
      status: 'broken',
      httpStatus: null,
      latencyMs,
      checkedAt,
      error: msg.slice(0, 120),
    };
  }
}

export async function checkAllAffiliateLinks(options: {
  clicksByKey: Record<string, number>;
  runLiveProbes: boolean;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}): Promise<AffiliateLinkHealth[]> {
  const links = listTrackedAffiliateLinks(options.env);
  const now = Date.now();

  const clicksForProvider = (id: string) => {
    let total = 0;
    for (const [key, count] of Object.entries(options.clicksByKey)) {
      const provider = key.includes(':') ? key.split(':').slice(1).join(':') : key;
      if (provider.toLowerCase() === id.toLowerCase()) total += count;
    }
    return total;
  };

  return Promise.all(
    links.map(async (link) => {
      const clicks = clicksForProvider(link.id);
      const cached = probeCache.get(link.url);
      if (!options.runLiveProbes) {
        return {
          ...link,
          clicks,
          probe: cached
            ? cached.probe
            : { status: 'unchecked' as const, httpStatus: null, latencyMs: null, checkedAt: null },
        };
      }
      if (!options.forceRefresh && cached && now - cached.checkedAtMs < PROBE_CACHE_TTL_MS) {
        return { ...link, clicks, probe: cached.probe };
      }
      const probe = await probeAffiliateUrl(link.url, options.fetchImpl);
      probeCache.set(link.url, { checkedAtMs: now, probe });
      return { ...link, clicks, probe };
    })
  );
}

function maskHouseholdId(id: string): string {
  if (id.length <= 6) return id;
  return `${id.slice(0, 5)}…${id.slice(-3)}`;
}

function lastActiveIso(h: Household): string | null {
  const candidates: string[] = [];
  if (h.snapshotAt) candidates.push(h.snapshotAt);
  if (h.createdAt) candidates.push(h.createdAt);
  if (Array.isArray(h.joined)) {
    for (const j of h.joined) if (j?.at) candidates.push(j.at);
  }
  if (Array.isArray(h.cookLog)) {
    for (const entry of h.cookLog as Array<{ date?: string }>) {
      if (entry?.date) candidates.push(entry.date);
    }
  }
  const valid = candidates.filter((d) => !Number.isNaN(Date.parse(d))).sort();
  return valid.length > 0 ? valid[valid.length - 1] : null;
}

export async function buildOwnerStatsSnapshot(input: {
  store: Store;
  telemetry: OwnerTelemetryState;
  uptimeSeconds: number;
  authMode: OwnerStatsSnapshot['authMode'];
  billingConfigured: boolean;
  configFlags: OwnerStatsSnapshot['server']['configFlags'];
  cashbackSnapshot?: {
    fetchedAt?: string;
    offers?: unknown[];
    sources?: Array<{ platform: string; ok: boolean; count: number; error?: string }>;
  } | null;
  dealsSnapshot?: DealsSnapshot | null;
  runLiveProbes?: boolean;
  forceRefreshProbes?: boolean;
  fetchImpl?: typeof fetch;
  now?: Date;
  env?: NodeJS.ProcessEnv;
}): Promise<OwnerStatsSnapshot> {
  const now = input.now || new Date();
  const nowMs = now.getTime();
  const env = input.env || process.env;
  const monthKey = now.toISOString().slice(0, 7);

  const [households, users] = await Promise.all([
    input.store.listHouseholds ? input.store.listHouseholds() : Promise.resolve([]),
    input.store.listUsers ? input.store.listUsers() : Promise.resolve([]),
  ]);

  let newHouseholds7d = 0;
  let newHouseholds30d = 0;
  let activeHouseholds24h = 0;
  let activeHouseholds7d = 0;
  let activeHouseholds30d = 0;
  let pushEnabledHouseholds = 0;
  let pushSubscriptions = 0;
  let monthlyAiScansTotal = 0;
  let totalDinnersCooked = 0;
  let totalShoppingItems = 0;

  const plans = { owner: 0, pro: 0, trialing: 0, lifetime: 0, free: 0 };
  const featureAdoption = {
    shopping: 0,
    fridge: 0,
    freezer: 0,
    cookLog: 0,
    takeaways: 0,
    dealPins: 0,
  };

  const ownerEmailsEnv = [env.PRO_OWNER_EMAILS, env.PRO_OWNER_EMAIL].filter(Boolean).join(',');
  const ownerHouseholdsEnv = env.PRO_OWNER_HOUSEHOLDS;

  const recentHouseholds: OwnerStatsSnapshot['users']['recentHouseholds'] = [];

  for (const { id, household: h } of households) {
    const createdMs = Date.parse(h.createdAt || '');
    if (!Number.isNaN(createdMs)) {
      if (nowMs - createdMs <= 7 * DAY_MS) newHouseholds7d += 1;
      if (nowMs - createdMs <= 30 * DAY_MS) newHouseholds30d += 1;
    }

    const lastActive = lastActiveIso(h);
    const activeMs = lastActive ? Date.parse(lastActive) : NaN;
    if (!Number.isNaN(activeMs)) {
      if (nowMs - activeMs <= DAY_MS) activeHouseholds24h += 1;
      if (nowMs - activeMs <= 7 * DAY_MS) activeHouseholds7d += 1;
      if (nowMs - activeMs <= 30 * DAY_MS) activeHouseholds30d += 1;
    }

    const pushCount = Array.isArray(h.push) ? h.push.length : 0;
    if (pushCount > 0) {
      pushEnabledHouseholds += 1;
      pushSubscriptions += pushCount;
    }

    const emails = (h.google || []).map((g) => g.email).filter(Boolean);
    const isOwner = isOwnerHousehold({
      householdId: id,
      googleEmails: emails,
      ownerEmailsEnv,
      ownerHouseholdsEnv,
    });
    const ent = resolveEntitlement({
      billing: h.billing,
      isOwner,
      billingConfigured: input.billingConfigured,
      now,
    });

    if (ent.isOwner) plans.owner += 1;
    else if (ent.plan === 'lifetime') plans.lifetime += 1;
    else if (ent.plan === 'pro' && ent.status === 'trialing') plans.trialing += 1;
    else if (ent.plan === 'pro') plans.pro += 1;
    else plans.free += 1;

    const scansThisMonth = h.billing?.aiUsage?.month === monthKey ? h.billing.aiUsage.scans : 0;
    monthlyAiScansTotal += scansThisMonth;

    const shopCount = Array.isArray(h.shopping?.items) ? h.shopping.items.length : 0;
    if (shopCount > 0) {
      featureAdoption.shopping += 1;
      totalShoppingItems += shopCount;
    }
    if (Array.isArray(h.fridge?.items) && h.fridge.items.length > 0) featureAdoption.fridge += 1;
    if (Array.isArray(h.freezer?.items) && h.freezer.items.length > 0) featureAdoption.freezer += 1;
    const cookCount = Array.isArray(h.cookLog) ? h.cookLog.length : 0;
    if (cookCount > 0) {
      featureAdoption.cookLog += 1;
      totalDinnersCooked += cookCount;
    }
    if (h.takeaways && Array.isArray(h.takeaways.spots) && h.takeaways.spots.length > 0) {
      featureAdoption.takeaways += 1;
    }
    if (Array.isArray(h.dealPins) && h.dealPins.length > 0) featureAdoption.dealPins += 1;

    recentHouseholds.push({
      idMasked: maskHouseholdId(id),
      createdAt: h.createdAt || '',
      lastActiveAt: lastActive,
      plan: ent.isOwner ? 'owner' : ent.status === 'trialing' ? 'trial' : ent.plan,
      googleCount: (h.google || []).length,
      dinnersCooked: cookCount,
      aiScansThisMonth: scansThisMonth,
    });
  }

  recentHouseholds.sort((a, b) => (b.lastActiveAt || b.createdAt).localeCompare(a.lastActiveAt || a.createdAt));

  // Build 14-day daily series for charts
  const dailySeries: OwnerStatsSnapshot['traffic']['dailySeries'] = [];
  let hitsLast7d = 0;
  let hitsLast30d = 0;
  let clicksLast7d = 0;
  const todayKey = utcDayKey(now);

  for (let offset = 29; offset >= 0; offset--) {
    const dayKey = utcDayKey(new Date(nowMs - offset * DAY_MS));
    const hits = input.telemetry.hitsByDay[dayKey] || 0;
    const errors = input.telemetry.errorsByDay[dayKey] || 0;
    const clicks = input.telemetry.affiliateClicksByDay[dayKey] || 0;
    hitsLast30d += hits;
    if (offset < 7) {
      hitsLast7d += hits;
      clicksLast7d += clicks;
    }
    if (offset < 14) {
      dailySeries.push({ date: dayKey, hits, errors, affiliateClicks: clicks });
    }
  }

  const topRoutes = Object.entries(input.telemetry.hitsByRoute)
    .map(([route, hits]) => ({ route, hits }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 12);

  const links = await checkAllAffiliateLinks({
    clicksByKey: input.telemetry.affiliateClicks,
    runLiveProbes: Boolean(input.runLiveProbes),
    forceRefresh: Boolean(input.forceRefreshProbes),
    fetchImpl: input.fetchImpl,
    env,
  });

  const totalClicks = Object.values(input.telemetry.affiliateClicks).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const clicksByChannel = Object.entries(input.telemetry.affiliateClicks)
    .map(([key, clicks]) => ({ key, clicks }))
    .sort((a, b) => b.clicks - a.clicks);

  const configuredCount = links.filter((l) => l.configured).length;
  const healthyCount = links.filter((l) => l.probe.status === 'ok' || l.probe.status === 'redirect').length;
  const brokenCount = links.filter((l) => l.probe.status === 'broken').length;

  const totalHits = input.telemetry.totalHits;
  const totalErrors = input.telemetry.totalErrors;
  const errorRatePct = totalHits > 0 ? Math.round((totalErrors / totalHits) * 1000) / 10 : 0;

  return {
    generatedAt: now.toISOString(),
    authMode: input.authMode,
    server: {
      uptimeSeconds: input.uptimeSeconds,
      storageBackend: input.store.backendKind || 'file',
      nodeEnv: String(env.NODE_ENV || 'development'),
      startedAt: input.telemetry.startedAt,
      configFlags: input.configFlags,
    },
    users: {
      totalHouseholds: households.length,
      googleUsers: users.length,
      newHouseholds7d,
      newHouseholds30d,
      activeHouseholds24h,
      activeHouseholds7d,
      activeHouseholds30d,
      pushEnabledHouseholds,
      pushSubscriptions,
      plans,
      monthlyAiScansTotal,
      featureAdoption,
      totalDinnersCooked,
      totalShoppingItems,
      recentHouseholds: recentHouseholds.slice(0, 15),
    },
    traffic: {
      totalHits,
      totalErrors,
      errorRatePct,
      hitsToday: input.telemetry.hitsByDay[todayKey] || 0,
      hitsLast7d,
      hitsLast30d,
      dailySeries,
      topRoutes,
    },
    affiliates: {
      totalClicks,
      clicksToday: input.telemetry.affiliateClicksByDay[todayKey] || 0,
      clicksLast7d,
      configuredCount,
      totalLinks: links.length,
      healthyCount,
      brokenCount,
      links,
      clicksByChannel,
    },
    feeds: {
      cashback: {
        fetchedAt: input.cashbackSnapshot?.fetchedAt || null,
        totalOffers: Array.isArray(input.cashbackSnapshot?.offers) ? input.cashbackSnapshot!.offers.length : 0,
        sources: Array.isArray(input.cashbackSnapshot?.sources) ? input.cashbackSnapshot!.sources : [],
      },
      deals: {
        fetchedAt: input.dealsSnapshot?.updatedAt || null,
        liveCount: input.dealsSnapshot?.liveCount ?? 0,
        calendarCount: Math.max(
          0,
          (Array.isArray(input.dealsSnapshot?.deals) ? input.dealsSnapshot!.deals.length : 0) -
            (input.dealsSnapshot?.liveCount ?? 0)
        ),
        awinConfigured: Boolean(input.dealsSnapshot?.liveConfigured),
      },
    },
  };
}
