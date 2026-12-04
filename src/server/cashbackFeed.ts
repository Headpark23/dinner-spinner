/**
 * Live UK grocery cashback offer feed service.
 * Fetches current, verified offers directly from public UK cashback portals:
 * - CheckoutSmart (https://checkoutsmart.com/deals)
 * - Shopmium UK (https://offers.shopmium.com/uk + offer detail pages)
 *
 * Never fabricates or falls back to static sample data: if an upstream site is
 * unreachable or changes markup, it returns an empty array for that source and
 * records the status honestly in the snapshot.
 */

export interface LiveCashbackOffer {
  id: string;
  productName: string;
  validProducts: string[];
  cashbackAmount: number;
  rewardLabel: string;
  isFreebie?: boolean;
  platform: 'shopmium' | 'checkoutsmart';
  validSupermarkets: string[];
  expiryDate: string;
  notes: string;
  offerUrl: string;
  imageUrl?: string;
}

export interface CashbackSourceStatus {
  platform: 'shopmium' | 'checkoutsmart';
  ok: boolean;
  count: number;
  error?: string;
}

export interface CashbackSnapshot {
  offers: LiveCashbackOffer[];
  sources: CashbackSourceStatus[];
  updatedAt: string;
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

export function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&pound;/gi, '£')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim();
}

const KNOWN_UK_SUPERMARKETS: [RegExp, string][] = [
  [/\btesco\b/i, 'Tesco'],
  [/\bsainsbury'?s?\b/i, "Sainsbury's"],
  [/\basda\b/i, 'Asda'],
  [/\bmorrisons?\b/i, 'Morrisons'],
  [/\bwaitrose\b/i, 'Waitrose'],
  [/\bco-?op\b/i, 'Co-op'],
  [/\bocado\b/i, 'Ocado'],
  [/\baldi\b/i, 'Aldi'],
  [/\blidl\b/i, 'Lidl'],
  [/\biceland\b/i, 'Iceland'],
  [/\b(m&s|marks\s*&\s*spencer)\b/i, 'M&S'],
  [/\bboots\b/i, 'Boots'],
  [/\bsuperdrug\b/i, 'Superdrug'],
  [/\bholland\s*&\s*barrett\b/i, 'Holland & Barrett'],
  [/\bwhsmith\b/i, 'WHSmith'],
  [/\bfarmfoods\b/i, 'Farmfoods'],
  [/\bheron\s*foods\b/i, 'Heron Foods'],
  [/\bspar\b/i, 'Spar'],
  [/\blondis\b/i, 'Londis'],
  [/\bone\s*stop\b/i, 'One Stop'],
];

export function extractUkSupermarkets(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const [re, canonical] of KNOWN_UK_SUPERMARKETS) {
    if (re.test(text) && !seen.has(canonical)) {
      seen.add(canonical);
      found.push(canonical);
    }
  }
  return found;
}

function addDaysIso(now: Date, days: number): string {
  const d = new Date(now.getTime() + Math.max(0, days) * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function parseReward(rawText: string): { cashbackAmount: number; rewardLabel: string; isFreebie: boolean } {
  const clean = stripTags(rawText).replace(/\s+/g, ' ').trim();
  if (!clean) return { cashbackAmount: 0, rewardLabel: '', isFreebie: false };

  const isFree = /\bfree\b|100%\s*off/i.test(clean);
  const gbpMatch = clean.match(/£\s*(\d+(?:\.\d{1,2})?)/);
  if (gbpMatch) {
    const amount = Math.round(Number.parseFloat(gbpMatch[1]) * 100) / 100;
    const pctMatch = clean.match(/(\d{1,3})\s*%\s*off/i);
    if (pctMatch) {
      return {
        cashbackAmount: Number.isFinite(amount) ? amount : 0,
        rewardLabel: `${pctMatch[1]}% off (up to £${amount.toFixed(2)})`,
        isFreebie: isFree,
      };
    }
    return {
      cashbackAmount: Number.isFinite(amount) ? amount : 0,
      rewardLabel: isFree ? `Free (up to £${amount.toFixed(2)})` : `£${amount.toFixed(2)}`,
      isFreebie: isFree,
    };
  }

  const penceMatch = clean.match(/\b(\d{1,3})\s*p\b/i);
  if (penceMatch) {
    const amount = Math.round(Number.parseInt(penceMatch[1], 10)) / 100;
    return {
      cashbackAmount: Number.isFinite(amount) ? amount : 0,
      rewardLabel: `£${amount.toFixed(2)}`,
      isFreebie: false,
    };
  }

  if (isFree) {
    return { cashbackAmount: 0, rewardLabel: 'Free', isFreebie: true };
  }

  const pctOnly = clean.match(/(\d{1,3})\s*%\s*off/i);
  if (pctOnly) {
    return { cashbackAmount: 0, rewardLabel: `${pctOnly[1]}% off`, isFreebie: false };
  }

  return { cashbackAmount: 0, rewardLabel: clean.slice(0, 32), isFreebie: false };
}

/**
 * Parses live UK offers from https://checkoutsmart.com/deals HTML.
 */
export function parseCheckoutSmartDealsHtml(html: string, now = new Date()): LiveCashbackOffer[] {
  if (!html || typeof html !== 'string') return [];

  const blocks = html.split(/<div class="deal"\s+id="deal_(\d+)">/);
  const offers: LiveCashbackOffer[] = [];
  const seenIds = new Set<string>();

  for (let i = 1; i < blocks.length - 1; i += 2) {
    const dealId = blocks[i];
    const body = blocks[i + 1] || '';
    const id = `cs-${dealId}`;
    if (seenIds.has(id)) continue;

    const titleMatch = body.match(/<div class="title-text">([\s\S]*?)<\/div>/i);
    const productName = stripTags(titleMatch?.[1] || '');
    if (!productName) continue;

    const rewardTop = stripTags(body.match(/<span class="reward-top-text">([\s\S]*?)<\/span>/i)?.[1] || '');
    const rewardMain = stripTags(body.match(/<span class="reward-text">([\s\S]*?)<\/span>/i)?.[1] || '');
    const rewardCombined = `${rewardTop} ${rewardMain}`.trim();
    const { cashbackAmount, rewardLabel, isFreebie } = parseReward(rewardCombined);
    if (cashbackAmount <= 0 && !isFreebie && !rewardLabel) continue;

    // Extract eligible supermarkets from the full hidden-content retailer list
    const hiddenStart = body.indexOf('<div class="hidden-content">');
    const hiddenHtml = hiddenStart >= 0 ? body.slice(hiddenStart) : body;
    const retailerMatches = [...hiddenHtml.matchAll(/<div class="retailer">([\s\S]*?)<\/div>/gi)];
    const retailerText = retailerMatches.map((m) => stripTags(m[1])).join(', ');
    const validSupermarkets = extractUkSupermarkets(retailerText);

    // Extract exact valid products (SKUs)
    const validListMatch = hiddenHtml.match(/<ul class="valid-product-list">([\s\S]*?)<\/ul>/i);
    const validProducts: string[] = [];
    if (validListMatch) {
      for (const li of validListMatch[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
        const cleanLi = stripTags(li[1]);
        if (cleanLi) validProducts.push(cleanLi);
      }
    }
    if (validProducts.length === 0) {
      validProducts.push(productName);
    }

    // Time left -> ISO expiry date
    const timeText = stripTags(body.match(/<div class="time-left-text">[\s\S]*?<p>([\s\S]*?)<\/p>/i)?.[1] || '');
    let daysLeft = 7;
    const dayMatch = timeText.match(/(\d+)\s*day/i);
    const hourMatch = timeText.match(/(\d+)\s*hour/i);
    if (dayMatch) daysLeft = Number.parseInt(dayMatch[1], 10);
    else if (hourMatch) daysLeft = 0;
    const expiryDate = addDaysIso(now, daysLeft);

    // Claims / concise notes
    const claimsText = stripTags(body.match(/<div class="claims-left-text">[\s\S]*?<p>([\s\S]*?)<\/p>/i)?.[1] || '');
    const termsText = stripTags(hiddenHtml.match(/<p class="terms">([\s\S]*?)<\/p>/i)?.[1] || '');
    const firstTermLine = termsText
      .split('\n')
      .map((l) => l.replace(/^-\s*/, '').trim())
      .find((l) => l.length > 0 && !/^all offers require/i.test(l));
    const notesParts = [claimsText ? `${claimsText} per account.` : '', firstTermLine || ''].filter(Boolean);
    const notes = notesParts.join(' ').slice(0, 220);

    const imgMatch = body.match(/<div class="main-image">\s*<img[^>]+src="([^"]+)"/i);
    const imageUrl = imgMatch?.[1] && /^https:\/\//i.test(imgMatch[1]) ? imgMatch[1] : undefined;

    seenIds.add(id);
    offers.push({
      id,
      productName,
      validProducts,
      cashbackAmount,
      rewardLabel: rewardLabel || (cashbackAmount > 0 ? `£${cashbackAmount.toFixed(2)}` : ''),
      ...(isFreebie ? { isFreebie: true } : {}),
      platform: 'checkoutsmart',
      validSupermarkets,
      expiryDate,
      notes,
      offerUrl: 'https://checkoutsmart.com/deals',
      ...(imageUrl ? { imageUrl } : {}),
    });
  }

  return offers;
}

export interface ShopmiumStub {
  offerId: string;
  productName: string;
  offerUrl: string;
  validSupermarkets: string[];
  expiryDate: string;
  imageUrl?: string;
}

/**
 * Parses the Shopmium UK index page (https://offers.shopmium.com/uk) into unique active offer stubs
 * with their supermarket availability inferred from the page's supermarket tabs.
 */
export function parseShopmiumIndexHtml(html: string, now = new Date()): ShopmiumStub[] {
  if (!html || typeof html !== 'string') return [];

  // Map data-tab-id -> canonical UK supermarket name
  const tabIdToMarket = new Map<string, string>();
  const tabRe = /data-tab="([^"]+)"\s+data-tab-id="([^"]+)"[\s\S]*?>\s*([^<\n]+)/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tabRe.exec(html)) !== null) {
    const tabId = tm[2].trim();
    const label = decodeHtmlEntities(tm[3].trim());
    const markets = extractUkSupermarkets(label);
    if (markets.length > 0) {
      tabIdToMarket.set(tabId, markets[0]);
    }
  }

  const byOfferId = new Map<string, ShopmiumStub>();
  const tileRe = /<li class="nodesListItem[\s\S]*?<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = tileRe.exec(html)) !== null) {
    const tile = m[0];
    const offerId = tile.match(/data-offer-id="([^"]+)"/i)?.[1]?.trim();
    if (!offerId) continue;

    const tabId = tile.match(/data-tab-id=\s*"([^"]+)"/i)?.[1]?.trim();
    const market = tabId ? tabIdToMarket.get(tabId) : undefined;

    const existing = byOfferId.get(offerId);
    if (existing) {
      if (market && !existing.validSupermarkets.includes(market)) {
        existing.validSupermarkets.push(market);
      }
      continue;
    }

    const productName = stripTags(tile.match(/<h3>([\s\S]*?)<\/h3>/i)?.[1] || '');
    const href = tile.match(/href="(https:\/\/offers\.shopmium\.com\/uk\/[^"]+)"/i)?.[1] || '';
    if (!productName || !href) continue;

    const daysMatch = tile.match(/offer-end">\s*(\d+)\s*d/i);
    const daysLeft = daysMatch ? Number.parseInt(daysMatch[1], 10) : 7;
    const expiryDate = addDaysIso(now, daysLeft);

    const imgMatch = tile.match(/node__productImageWrapper[\s\S]*?<img[^>]+src="(https:\/\/[^"]+)"/i);

    byOfferId.set(offerId, {
      offerId,
      productName,
      offerUrl: href,
      validSupermarkets: market ? [market] : [],
      expiryDate,
      ...(imgMatch?.[1] ? { imageUrl: imgMatch[1] } : {}),
    });
  }

  return Array.from(byOfferId.values());
}

/**
 * Enriches a Shopmium offer stub using its public detail page HTML (https://offers.shopmium.com/uk/n/...).
 */
export function parseShopmiumDetailHtml(stub: ShopmiumStub, html: string): LiveCashbackOffer | null {
  if (!html || typeof html !== 'string') return null;

  // 1. Rebate / reward line (capture full Offers-RebateLine container so "50% * OFF £0.85" stays together)
  const rebateBlockMatch = html.match(/Offers-RebateLine[^>]*>([\s\S]{0,500}?)<\/div>/i);
  const rebateText = stripTags(rebateBlockMatch?.[1] || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const rewardParsed = parseReward(rebateText);

  // 2. Terms and conditions text
  const termsIdx = html.search(/Offer terms and conditions/i);
  const termsSlice = termsIdx >= 0 ? stripTags(html.slice(termsIdx, termsIdx + 3500)) : stripTags(html);

  // 3. Expiry date from "to DD/MM/YYYY"
  let expiryDate = stub.expiryDate;
  const endDateMatch = termsSlice.match(/\bto\s+(\d{2})\/(\d{2})\/(\d{4})\b/i);
  if (endDateMatch) {
    expiryDate = `${endDateMatch[3]}-${endDateMatch[2]}-${endDateMatch[1]}`;
  }

  // 4. Eligible supermarkets from "at ... ONLY" merged with tab markets
  const atOnlyMatch = termsSlice.match(/\bat\s+([^.]{3,160}?)\s+ONLY\b/i);
  const termsMarkets = atOnlyMatch ? extractUkSupermarkets(atOnlyMatch[1]) : [];
  const validSupermarkets = Array.from(new Set([...termsMarkets, ...stub.validSupermarkets]));

  // 5. Exact eligible products list ("Eligible product(s) are as follows: - Product A (£1.50) - Product B (£2.00)")
  const validProducts: string[] = [];
  const eligibleMatch = termsSlice.match(
    /Eligible product(?:\(s\)|s)?\s+(?:are|is)\s+as\s+follows:\s*([\s\S]{3,1200}?)(?:This offer cannot|Cannot be used|Offer cannot|Please note|Maximum|Valid for|Not valid|\.\s+[A-Z]|$)/i
  );
  if (eligibleMatch) {
    const rawItems = eligibleMatch[1]
      .split(/\s+-\s+|^\s*-\s*|\n+/)
      .map((s) =>
        s
          .replace(/\(\s*£\s*\d+(?:\.\d{1,2})?\s*\)/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter((s) => s.length >= 3);
    for (const item of rawItems) {
      if (!validProducts.includes(item)) validProducts.push(item);
    }
  }
  if (validProducts.length === 0) {
    validProducts.push(stub.productName);
  }

  // If reward wasn't in the highlight span, check terms for flat £ or % off
  let cashbackAmount = rewardParsed.cashbackAmount;
  let rewardLabel = rewardParsed.rewardLabel;
  let isFreebie = rewardParsed.isFreebie;
  if (cashbackAmount <= 0 && !rewardLabel) {
    const fallback = parseReward(termsSlice.slice(0, 350));
    cashbackAmount = fallback.cashbackAmount;
    rewardLabel = fallback.rewardLabel;
    isFreebie = fallback.isFreebie;
  }

  // If still nothing useful for reward, skip
  if (cashbackAmount <= 0 && !isFreebie && !rewardLabel) {
    return null;
  }

  // Concise notes (avoid splitting on decimal points like £1.00)
  const summaryMatch = termsSlice.match(/Offer\s+[‘'"].+?\.(?=\s|$)/i);
  const notes = (summaryMatch ? summaryMatch[0] : termsSlice.slice(0, 180))
    .replace(/^Offer terms and conditions\s*\*?\s*:?\s*/i, '')
    .trim()
    .slice(0, 220);

  return {
    id: `sm-${stub.offerId}`,
    productName: stub.productName,
    validProducts,
    cashbackAmount,
    rewardLabel: rewardLabel || (cashbackAmount > 0 ? `£${cashbackAmount.toFixed(2)}` : ''),
    ...(isFreebie ? { isFreebie: true } : {}),
    platform: 'shopmium',
    validSupermarkets,
    expiryDate,
    notes,
    offerUrl: stub.offerUrl,
    ...(stub.imageUrl ? { imageUrl: stub.imageUrl } : {}),
  };
}

async function fetchWithTimeout(fetchFn: typeof fetch, url: string, timeoutMs = 8000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-GB,en;q=0.9',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

export interface CashbackServiceOptions {
  fetchImpl?: typeof fetch;
  cacheTtlMs?: number;
  maxShopmiumDetailFetches?: number;
}

/**
 * Creates a cached live UK grocery cashback offer loader.
 * Fetches live offers from CheckoutSmart and Shopmium UK (cached 6h by default).
 */
export function createCashbackService(opts: CashbackServiceOptions = {}) {
  const ttl = opts.cacheTtlMs ?? 6 * 3600 * 1000;
  const maxDetail = opts.maxShopmiumDetailFetches ?? 40;
  let cached: { snapshot: CashbackSnapshot; expiresAt: number } | null = null;
  let inFlight: Promise<CashbackSnapshot> | null = null;

  const loadFresh = async (now: Date): Promise<CashbackSnapshot> => {
    const fetchFn = opts.fetchImpl ?? fetch;
    const sources: CashbackSourceStatus[] = [];
    const offers: LiveCashbackOffer[] = [];

    const [csResult, smResult] = await Promise.allSettled([
      (async () => {
        const html = await fetchWithTimeout(fetchFn, 'https://checkoutsmart.com/deals', 9000);
        return parseCheckoutSmartDealsHtml(html, now);
      })(),
      (async () => {
        const indexHtml = await fetchWithTimeout(fetchFn, 'https://offers.shopmium.com/uk', 9000);
        const stubs = parseShopmiumIndexHtml(indexHtml, now).slice(0, maxDetail);
        const enriched = await mapWithConcurrency(stubs, 6, async (stub) => {
          try {
            const detailHtml = await fetchWithTimeout(fetchFn, stub.offerUrl, 7000);
            return parseShopmiumDetailHtml(stub, detailHtml);
          } catch {
            return null;
          }
        });
        return enriched.filter((o): o is LiveCashbackOffer => o !== null);
      })(),
    ]);

    if (csResult.status === 'fulfilled') {
      offers.push(...csResult.value);
      sources.push({ platform: 'checkoutsmart', ok: true, count: csResult.value.length });
    } else {
      sources.push({
        platform: 'checkoutsmart',
        ok: false,
        count: 0,
        error: csResult.reason instanceof Error ? csResult.reason.message : 'Unavailable',
      });
    }

    if (smResult.status === 'fulfilled') {
      offers.push(...smResult.value);
      sources.push({ platform: 'shopmium', ok: true, count: smResult.value.length });
    } else {
      sources.push({
        platform: 'shopmium',
        ok: false,
        count: 0,
        error: smResult.reason instanceof Error ? smResult.reason.message : 'Unavailable',
      });
    }

    const snapshot: CashbackSnapshot = {
      offers,
      sources,
      updatedAt: now.toISOString(),
    };

    // Only cache for the full TTL if at least one live source succeeded.
    const anyOk = sources.some((s) => s.ok && s.count > 0);
    cached = {
      snapshot,
      expiresAt: now.getTime() + (anyOk ? ttl : 5 * 60_000),
    };

    return snapshot;
  };

  const getOffers = async (now = new Date()): Promise<CashbackSnapshot> => {
    if (cached && cached.expiresAt > now.getTime()) {
      return cached.snapshot;
    }
    if (!inFlight) {
      inFlight = loadFresh(now).finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  };

  return {
    getOffers,
    clearCache: () => {
      cached = null;
    },
  };
}
