import { getPlatformConfig } from '../config/affiliateConfig.js';

/**
 * @typedef {Object} CashbackOffer
 * @property {string} id
 * @property {string} productName
 * @property {string[]} [validProducts]
 * @property {string[]} [keywords]
 * @property {number} cashbackAmount
 * @property {string} [rewardLabel]
 * @property {boolean} [isFreebie]
 * @property {string} platform
 * @property {string[]} validSupermarkets
 * @property {string} expiryDate
 * @property {string} notes
 * @property {string} [offerUrl]
 * @property {string} [imageUrl]
 * @property {{brands: string[], variants: string[], packSizes: string[], requiredTerms?: string[], excludedTerms?: string[]}} [verification]
 */

/**
 * @typedef {Object} ShoppingListItemLike
 * @property {string} id
 * @property {string} name
 * @property {boolean} [checked]
 * @property {string} [quantity]
 * @property {string} [packSize]
 * @property {string} [rawLine]
 * @property {string} [forMeal]
 * @property {string} [addedBy]
 */

/**
 * @typedef {Object} MatchedShoppingItem
 * @property {ShoppingListItemLike} item
 * @property {CashbackOffer[]} offers
 * @property {CashbackOffer} bestOffer
 */

/**
 * @typedef {Object} CashbackMatchResult
 * @property {Record<string, CashbackOffer[]>} matchesByItemId
 * @property {MatchedShoppingItem[]} matchedItems
 * @property {number} totalPotentialSavings
 * @property {MatchedShoppingItem[]} checkedMatchedItems
 * @property {number} checkedPotentialSavings
 * @property {string[]} checkedPlatformNames
 * @property {string[]} matchedPlatformNames
 */

const CONNECTOR_WORDS = new Set([
  'and',
  'with',
  'of',
  'in',
  'for',
  'the',
  'a',
  'an',
  'or',
  'to',
  'by',
  'from',
  'uk',
  'pack',
  'packs',
  'pouch',
  'pouches',
  'bottle',
  'bottles',
  'tin',
  'tins',
  'can',
  'cans',
  'jar',
  'jars',
  'tub',
  'tubs',
  'carton',
  'cartons',
  'box',
  'boxes',
  'bag',
  'bags',
]);

const REDUCED_ITEM_RE = /\b(reduced\s+to\s+clear|yellow\s+sticker|whoops|clearance|short\s+dated)\b/i;

const SUPERMARKET_PATTERNS = [
  [/\btesco\b/i, 'tesco'],
  [/\bsainsbury'?s?\b/i, "sainsbury's"],
  [/\basda\b/i, 'asda'],
  [/\bmorrisons?\b/i, 'morrisons'],
  [/\bwaitrose\b/i, 'waitrose'],
  [/\bco-?op\b/i, 'co-op'],
  [/\bocado\b/i, 'ocado'],
  [/\baldi\b/i, 'aldi'],
  [/\blidl\b/i, 'lidl'],
  [/\biceland\b/i, 'iceland'],
  [/\b(m&s|marks\s*&\s*spencer|marks\s+and\s+spencer)\b/i, 'm&s'],
  [/\bboots\b/i, 'boots'],
  [/\bsuperdrug\b/i, 'superdrug'],
  [/\bholland\s*&\s*barrett\b/i, 'holland & barrett'],
  [/\bwhsmith\b/i, 'whsmith'],
  [/\bfarmfoods\b/i, 'farmfoods'],
  [/\bheron\s*foods\b/i, 'heron foods'],
  [/\bspar\b/i, 'spar'],
  [/\blondis\b/i, 'londis'],
  [/\bone\s*stop\b/i, 'one stop'],
];

/**
 * Normalise product wording and pack-size notation for exact phrase checks.
 * @param {string} value
 * @returns {string}
 */
export function normalizeText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[’‘`]/g, "'")
    .replace(/&/g, ' and ')
    .replace(/\byoghurt\b/g, 'yogurt')
    .replace(/(\d)\s*[x×]\s*(\d)/g, '$1x$2')
    .replace(/(\d)\s+(kg|g|ml|cl|l)\b/g, '$1$2')
    .replace(/[^a-z0-9%'+.]+/g, ' ')
    .replace(/(^|\s)\.+|\.+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalise a UK supermarket name to its canonical lowercase chain key.
 * @param {string} storeName
 * @returns {string}
 */
export function canonicalSupermarket(storeName) {
  const raw = String(storeName || '').trim();
  if (!raw) return '';
  for (const [re, canonical] of SUPERMARKET_PATTERNS) {
    if (re.test(raw)) return canonical;
  }
  return raw.toLowerCase();
}

/**
 * Check whether an offer is valid at the given supermarket (and not excluded for Express/Local).
 * @param {string | undefined} storeName
 * @param {CashbackOffer} offer
 * @returns {boolean}
 */
export function isStoreEligible(storeName, offer) {
  if (!storeName || !String(storeName).trim()) return true;
  const storeCanon = canonicalSupermarket(storeName);
  if (!storeCanon) return true;

  const validMarkets = Array.isArray(offer?.validSupermarkets) ? offer.validSupermarkets : [];
  if (validMarkets.length === 0) return false;

  const normalizedMarkets = validMarkets.map((m) => canonicalSupermarket(m));
  if (!normalizedMarkets.includes(storeCanon)) return false;

  // Respect explicit store-format exclusions in notes (e.g. "Excludes Tesco Express")
  const notesLower = String(offer?.notes || '').toLowerCase();
  const storeLower = String(storeName).toLowerCase();
  if (/\btesco\s+express\b/.test(storeLower) && /excludes?[^.]*tesco\s+express/.test(notesLower)) {
    return false;
  }
  if (/\bsainsbury'?s\s+local\b/.test(storeLower) && /excludes?[^.]*sainsbury'?s\s+local/.test(notesLower)) {
    return false;
  }
  return true;
}

/**
 * Check whether an offer has expired relative to a reference YYYY-MM-DD date.
 * @param {CashbackOffer} offer
 * @param {string} [referenceDate]
 * @returns {boolean}
 */
export function isOfferExpired(offer, referenceDate) {
  const expiry = String(offer?.expiryDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return false;
  const ref =
    referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
      ? referenceDate
      : new Date().toISOString().slice(0, 10);
  return ref > expiry;
}

/**
 * Convert a numeric weight/volume into a canonical base unit string (e.g. 0.5l -> 500ml, 1kg -> 1000g).
 * @param {number} num
 * @param {string} unit
 * @returns {string}
 */
function canonicalMeasure(num, unit) {
  const u = unit.toLowerCase();
  if (u === 'kg') return `${Math.round(num * 1000)}g`;
  if (u === 'g') return `${Math.round(num)}g`;
  if (u === 'l') return `${Math.round(num * 1000)}ml`;
  if (u === 'cl') return `${Math.round(num * 10)}ml`;
  if (u === 'ml') return `${Math.round(num)}ml`;
  return `${num}${u}`;
}

/**
 * Extract canonical pack sizes, multipacks, and pack counts from a product string.
 * @param {string} text
 * @returns {string[]}
 */
export function extractPackSpecs(text) {
  const norm = normalizeText(text);
  if (!norm) return [];

  const specs = new Set();

  // Multipacks first: e.g. 4x415g, 6x330ml
  const multiRe = /\b(\d+)x(\d+(?:\.\d+)?)(kg|g|ml|cl|l)\b/g;
  let m;
  while ((m = multiRe.exec(norm)) !== null) {
    specs.add(`${m[1]}x${canonicalMeasure(Number.parseFloat(m[2]), m[3])}`);
  }

  // Strip multipacks before scanning single measures so "4x415g" doesn't also match "415g"
  const withoutMulti = norm.replace(multiRe, ' ');

  const measureRe = /\b(\d+(?:\.\d+)?)(kg|g|ml|cl|l)\b/g;
  while ((m = measureRe.exec(withoutMulti)) !== null) {
    specs.add(canonicalMeasure(Number.parseFloat(m[1]), m[2]));
  }

  // Pack counts: e.g. "80 tea bags", "6 pack", "8pk", "12 rolls", "4 pack"
  const countRe = /\b(\d+)\s*(?:pack|pk|pck|tea\s+bags?|teabags?|bags?|rolls?|tins?|cans?|bottles?|bars?|pods?|tabs?|capsules?|sachets?|slices?|eggs?|wraps?)\b/g;
  while ((m = countRe.exec(withoutMulti)) !== null) {
    specs.add(`count:${Number.parseInt(m[1], 10)}`);
  }

  return Array.from(specs);
}

/**
 * Extract core identifying tokens (brand + product + flavour) from a valid SKU string,
 * removing pack-size tokens and pure connectors.
 * @param {string} text
 * @returns {string[]}
 */
function extractCoreTokens(text) {
  const norm = normalizeText(text)
    .replace(/\b\d+x\d+(?:\.\d+)?(?:kg|g|ml|cl|l)\b/g, ' ')
    .replace(/\b\d+(?:\.\d+)?(?:kg|g|ml|cl|l)\b/g, ' ')
    .replace(/\b\d+\s*(?:pack|pk|pck)\b/g, ' ');

  return norm
    .split(/\s+/)
    .map((t) => t.replace(/^'+|'+$/g, ''))
    .filter((t) => t.length >= 2 && !CONNECTOR_WORDS.has(t));
}

function tokenPresentInCandidate(token, candidateTokens) {
  if (candidateTokens.has(token)) return true;
  // Simple plural/singular match (e.g. shot <-> shots, crisp <-> crisps)
  if (token.endsWith('s') && token.length > 3 && candidateTokens.has(token.slice(0, -1))) return true;
  if (candidateTokens.has(`${token}s`)) return true;
  // Apostrophe-stripped brand match (e.g. patak's <-> pataks, ben's <-> bens)
  const noApos = token.replace(/'/g, '');
  if (noApos !== token && candidateTokens.has(noApos)) return true;
  return false;
}

/**
 * Strict SKU matcher for a live validProduct string (e.g. "Arla Big Milk 250ml").
 * Requires EVERY core identifying token (brand + product + variant) AND EVERY specified
 * pack size/count to match the candidate item.
 * @param {string} candidateRaw
 * @param {string} validProduct
 * @param {string} [fallbackProductName]
 * @returns {boolean}
 */
function matchesValidProduct(candidateRaw, validProduct, fallbackProductName = '') {
  const coreTokens = extractCoreTokens(validProduct);
  // Refuse overly generic single-word product names to prevent false positives.
  if (coreTokens.length < 2) return false;

  const offerSpecs = extractPackSpecs(validProduct);
  const effectiveSpecs = offerSpecs.length > 0 ? offerSpecs : extractPackSpecs(fallbackProductName);

  const candidateNorm = normalizeText(candidateRaw);
  const candidateTokens = new Set(
    candidateNorm
      .split(/\s+/)
      .flatMap((t) => {
        const clean = t.replace(/^'+|'+$/g, '');
        const noApos = clean.replace(/'/g, '');
        return noApos !== clean ? [clean, noApos] : [clean];
      })
      .filter(Boolean)
  );

  // Every identifying brand/variant token must be present.
  for (const token of coreTokens) {
    if (!tokenPresentInCandidate(token, candidateTokens)) {
      return false;
    }
  }

  // If the offer specifies a pack size or count, the candidate MUST confirm that exact size/count.
  if (effectiveSpecs.length > 0) {
    const candidateSpecs = new Set(extractPackSpecs(candidateRaw));
    for (const spec of effectiveSpecs) {
      if (!candidateSpecs.has(spec)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Returns true ONLY when the item supplies an exact match for the offer:
 * - Offer is not expired relative to receiptDate / today
 * - Store (when known) is in offer.validSupermarkets and not excluded
 * - Item is not marked reduced-to-clear
 * - Either structured verification metadata (brand + variant + packSize) OR an exact
 *   live validProduct SKU (all brand/variant tokens + exact pack size) matches.
 *
 * @param {string} itemName
 * @param {CashbackOffer} offer
 * @param {string} [itemQuantity]
 * @param {{ storeName?: string, receiptDate?: string, rawLine?: string }} [options]
 * @returns {boolean}
 */
export function offerMatchesItem(itemName, offer, itemQuantity = '', options = {}) {
  const candidateRaw = [itemName, itemQuantity, options?.rawLine].filter(Boolean).join(' ');
  const candidate = normalizeText(candidateRaw);
  if (!candidate || !offer) return false;

  if (REDUCED_ITEM_RE.test(candidateRaw)) return false;
  if (isOfferExpired(offer, options?.receiptDate)) return false;
  if (!isStoreEligible(options?.storeName, offer)) return false;

  const verification = offer.verification;
  if (verification) {
    const hasPhrase = (rawTerm) => {
      const term = normalizeText(rawTerm);
      return Boolean(term) && ` ${candidate} `.includes(` ${term} `);
    };
    const hasAny = (terms) => Array.isArray(terms) && terms.length > 0 && terms.some(hasPhrase);
    const hasAll = (terms) => !Array.isArray(terms) || terms.every(hasPhrase);

    if (!hasAny(verification.brands)) return false;
    if (!hasAny(verification.variants)) return false;
    if (!hasAny(verification.packSizes)) return false;
    if (!hasAll(verification.requiredTerms)) return false;
    if (Array.isArray(verification.excludedTerms) && verification.excludedTerms.some(hasPhrase)) return false;
    return true;
  }

  const validProducts = Array.isArray(offer.validProducts) ? offer.validProducts : [];
  if (validProducts.length === 0) return false;

  return validProducts.some((vp) => matchesValidProduct(candidateRaw, vp, offer.productName));
}

/**
 * Compute unique-offer potential savings across a set of matched items.
 * Deduplicates by offer id because UK cashback apps typically allow one claim per offer per receipt.
 * @param {MatchedShoppingItem[]} matchedItems
 * @returns {number}
 */
function sumUniqueBestOfferSavings(matchedItems) {
  const seenOfferIds = new Set();
  let total = 0;

  for (const entry of matchedItems) {
    const offer = entry.bestOffer;
    if (!offer || seenOfferIds.has(offer.id)) continue;
    seenOfferIds.add(offer.id);
    const amount = Number(offer.cashbackAmount);
    if (Number.isFinite(amount) && amount > 0) {
      total += amount;
    }
  }

  return Math.round(total * 100) / 100;
}

/**
 * Matches Dinner Spinner shopping list or receipt items against live UK cashback offers.
 * Defaults to an empty array (no sample data).
 * @param {ShoppingListItemLike[]} shoppingList
 * @param {CashbackOffer[]} [offers]
 * @param {{ storeName?: string, receiptDate?: string }} [options]
 * @returns {CashbackMatchResult}
 */
export function matchOffersToList(shoppingList, offers = [], options = {}) {
  const safeList = Array.isArray(shoppingList) ? shoppingList : [];
  const safeOffers = Array.isArray(offers) ? offers : [];

  /** @type {Record<string, CashbackOffer[]>} */
  const matchesByItemId = {};
  /** @type {MatchedShoppingItem[]} */
  const matchedItems = [];
  /** @type {MatchedShoppingItem[]} */
  const checkedMatchedItems = [];

  for (let i = 0; i < safeList.length; i++) {
    const item = safeList[i];
    if (!item || typeof item.name !== 'string') continue;

    const quantityStr = [item.quantity, item.packSize].filter(Boolean).join(' ');
    const matched = safeOffers
      .filter((offer) =>
        offerMatchesItem(item.name, offer, quantityStr, {
          storeName: options?.storeName,
          receiptDate: options?.receiptDate,
          rawLine: item.rawLine,
        })
      )
      .sort((a, b) => (Number(b.cashbackAmount) || 0) - (Number(a.cashbackAmount) || 0));

    if (matched.length === 0) continue;

    const key = item.id ?? `${item.name}_${i}`;
    matchesByItemId[key] = matched;

    const entry = {
      item,
      offers: matched,
      bestOffer: matched[0],
    };

    matchedItems.push(entry);
    if (item.checked) {
      checkedMatchedItems.push(entry);
    }
  }

  const totalPotentialSavings = sumUniqueBestOfferSavings(matchedItems);
  const checkedPotentialSavings = sumUniqueBestOfferSavings(checkedMatchedItems);

  const checkedPlatformSet = new Set();
  for (const entry of checkedMatchedItems) {
    const config = getPlatformConfig(entry.bestOffer.platform);
    checkedPlatformSet.add(config ? config.name : entry.bestOffer.platform);
  }

  const matchedPlatformSet = new Set();
  for (const entry of matchedItems) {
    const config = getPlatformConfig(entry.bestOffer.platform);
    matchedPlatformSet.add(config ? config.name : entry.bestOffer.platform);
  }

  return {
    matchesByItemId,
    matchedItems,
    totalPotentialSavings,
    checkedMatchedItems,
    checkedPotentialSavings,
    checkedPlatformNames: Array.from(checkedPlatformSet),
    matchedPlatformNames: Array.from(matchedPlatformSet),
  };
}

/**
 * Convenience wrapper for matching scanned supermarket receipt items against live offers.
 * Enforces exact store eligibility, expiry date, brand, variant, and pack size.
 * @param {Array<{ id?: string, name: string, quantity?: string, packSize?: string, rawLine?: string }>} receiptItems
 * @param {CashbackOffer[]} offers
 * @param {{ storeName?: string, receiptDate?: string }} [options]
 */
export function matchReceiptToOffers(receiptItems, offers = [], options = {}) {
  const normalizedItems = (Array.isArray(receiptItems) ? receiptItems : []).map((item, idx) => ({
    ...item,
    id: item?.id || `rcpt_${idx}`,
    checked: true,
  }));
  return matchOffersToList(normalizedItems, offers, options);
}

const GENERIC_SHOPPING_MODIFIERS = new Set([
  'fresh',
  'organic',
  'british',
  'uk',
  'free',
  'range',
  'large',
  'medium',
  'small',
  'mini',
  'baby',
  'family',
  'big',
  'pack',
  'packs',
  'tin',
  'tins',
  'tinned',
  'canned',
  'jar',
  'jars',
  'bottle',
  'bottles',
  'bag',
  'bags',
  'box',
  'boxes',
  'carton',
  'tub',
  'pouch',
  'sliced',
  'chopped',
  'diced',
  'grated',
  'whole',
  'semi',
  'skimmed',
  'natural',
  'plain',
  'light',
  'low',
  'fat',
  'extra',
  'virgin',
  'style',
  'original',
  'classic',
  'some',
  'any',
  'good',
]);

/**
 * Find pre-shop brand cashback nudges for unchecked shopping list items that are NOT
 * already an exact match. Helps users pick a cashback-eligible brand before they shop.
 *
 * Requires EVERY meaningful food token from the shopping item (excluding generic modifiers
 * like "fresh", "tinned", "large") to appear in the live offer's product name / valid SKUs,
 * so specifying a different brand never triggers a wrong nudge.
 *
 * @param {ShoppingListItemLike[]} shoppingList
 * @param {CashbackOffer[]} [offers]
 * @param {{ referenceDate?: string, exactMatchesByItemId?: Record<string, CashbackOffer[]> }} [options]
 */
export function findPreShopCashbackNudges(shoppingList, offers = [], options = {}) {
  const safeList = Array.isArray(shoppingList) ? shoppingList : [];
  const safeOffers = (Array.isArray(offers) ? offers : []).filter(
    (offer) => offer && !isOfferExpired(offer, options?.referenceDate)
  );
  const exactMap = options?.exactMatchesByItemId || {};

  /** @type {Record<string, CashbackOffer[]>} */
  const nudgesByItemId = {};
  /** @type {MatchedShoppingItem[]} */
  const nudgedItems = [];

  if (safeOffers.length === 0) {
    return { nudgesByItemId, nudgedItems, totalPotentialNudgeSavings: 0 };
  }

  const offerTokenCache = safeOffers.map((offer) => {
    const combined = [offer.productName, ...(Array.isArray(offer.validProducts) ? offer.validProducts : [])].join(' ');
    const norm = normalizeText(combined);
    const tokens = new Set(
      norm
        .split(/\s+/)
        .flatMap((t) => {
          const clean = t.replace(/^'+|'+$/g, '');
          const noApos = clean.replace(/'/g, '');
          return noApos !== clean ? [clean, noApos] : [clean];
        })
        .filter((t) => t.length >= 2)
    );
    return { offer, tokens };
  });

  for (let i = 0; i < safeList.length; i++) {
    const item = safeList[i];
    if (!item || typeof item.name !== 'string' || item.checked) continue;
    const key = item.id ?? `${item.name}_${i}`;
    if (exactMap[key]?.length) continue;

    const itemTokens = extractCoreTokens(item.name).filter(
      (t) => t.length >= 3 && !GENERIC_SHOPPING_MODIFIERS.has(t) && !/^\d+$/.test(t)
    );
    if (itemTokens.length === 0) continue;

    const matched = offerTokenCache
      .filter(({ tokens }) => itemTokens.every((tok) => tokenPresentInCandidate(tok, tokens)))
      .map(({ offer }) => offer)
      .sort((a, b) => (Number(b.cashbackAmount) || 0) - (Number(a.cashbackAmount) || 0));

    if (matched.length === 0) continue;

    nudgesByItemId[key] = matched;
    nudgedItems.push({
      item,
      offers: matched,
      bestOffer: matched[0],
    });
  }

  return {
    nudgesByItemId,
    nudgedItems,
    totalPotentialNudgeSavings: sumUniqueBestOfferSavings(nudgedItems),
  };
}

/**
 * Format a numeric GBP amount as £X.XX.
 * @param {number} amount
 * @returns {string}
 */
export function formatGBP(amount) {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `£${safe.toFixed(2)}`;
}

/**
 * Format an offer's reward label (handles Freebies, % off, and £X.XX cleanly).
 * @param {CashbackOffer} offer
 * @returns {string}
 */
export function formatOfferReward(offer) {
  if (!offer) return '£0.00';
  if (offer.rewardLabel && String(offer.rewardLabel).trim()) {
    return String(offer.rewardLabel).trim();
  }
  if (offer.isFreebie) return 'Free';
  return formatGBP(offer.cashbackAmount);
}

/**
 * Join platform names in natural UK English (e.g. "Shopmium & CheckoutSmart").
 * @param {string[]} names
 * @returns {string}
 */
export function formatPlatformList(names) {
  const clean = (Array.isArray(names) ? names : []).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} & ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')} & ${clean[clean.length - 1]}`;
}

/**
 * Format an ISO YYYY-MM-DD date string into UK display style (e.g. "31 Jan 2027").
 * @param {string} isoDate
 * @returns {string}
 */
export function formatUkExpiryDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default matchOffersToList;
