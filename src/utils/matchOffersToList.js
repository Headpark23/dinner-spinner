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
 * Specialised product categories that must NEVER be suggested for a generic grocery item
 * unless the user's shopping list item explicitly asks for that category.
 */
const RESTRICTED_OFFER_CATEGORIES = [
  {
    // Baby formula, infant/toddler milk, weaning pouches, and age-staged toddler products (e.g. "1yr+", "6m+")
    offerRe:
      /\b(baby|infant|toddler|formula|follow[\s-]*on|first\s+infant|growing[\s-]*up|stage\s*[1-4]|newborn|weaning|aptamil|kendamil|cow\s*(?:&|and)\s*gate|sma\b|hipp\s+organic|enfamil|ella'?s\s+kitchen|heinz\s+baby|kiddylicious|organix|piccolo|little\s+freddie|big\s+milk)\b|\b\d+\s*(?:m|mo|months?|yr|yrs|years?)\s*\+/i,
    userOptInRe:
      /\b(baby|infant|toddler|formula|follow[\s-]*on|growing[\s-]*up|stage\s*[1-4]|newborn|weaning|aptamil|kendamil|cow\s*(?:&|and)\s*gate|sma\b|hipp|enfamil|big\s+milk)\b|\b\d+\s*(?:m|mo|months?|yr|yrs|years?)\s*\+/i,
  },
  {
    // Pet food and pet treats
    offerRe:
      /\b(cat|cats|dog|dogs|puppy|puppies|kitten|kittens|pet|pets|whiskas|felix|pedigree|purina|sheba|dreamies|iams|bakers|cesar|gourmet\s+gold|lily'?s\s+kitchen|harringtons)\b/i,
    userOptInRe:
      /\b(cat|cats|dog|dogs|puppy|puppies|kitten|kittens|pet|pets|whiskas|felix|pedigree|purina|sheba|dreamies|iams)\b/i,
  },
  {
    // Toiletries, personal care, household cleaning, and supplements
    offerRe:
      /\b(shampoo|conditioner|shower\s+gel|shower\s+cream|body\s+wash|body\s+lotion|body\s+butter|hand\s+wash|hand\s+cream|face\s+cream|day\s+cream|night\s+cream|eye\s+cream|moisturis\w*|cleanser|micellar|serum|toothpaste|mouthwash|deodorant|antiperspirant|razor|shaving|sun\s*cream|spf\s*\d+|bleach|detergent|laundry|fabric\s+softener|fabric\s+conditioner|washing[\s-]*up|dishwasher|surface\s+spray|toilet\s+cleaner|air\s+freshener|stain\s+remover|nappies|nappy|wipes|tampons?|sanitary|supplements?|vitamins?\s+tablets?|capsules?|tablets?|lozenges?|pain\s+relief)\b/i,
    userOptInRe:
      /\b(shampoo|conditioner|shower\s+gel|shower\s+cream|body\s+wash|body\s+lotion|body\s+butter|hand\s+wash|hand\s+cream|face\s+cream|day\s+cream|night\s+cream|eye\s+cream|moisturis\w*|cleanser|micellar|serum|toothpaste|mouthwash|deodorant|antiperspirant|razor|shaving|sun\s*cream|spf\s*\d+|bleach|detergent|laundry|fabric\s+softener|fabric\s+conditioner|washing[\s-]*up|dishwasher|surface\s+spray|toilet\s+cleaner|air\s+freshener|stain\s+remover|nappies|nappy|wipes|tampons?|sanitary|supplements?|vitamins?|capsules?|tablets?|lozenges?)\b/i,
  },
  {
    // Alcoholic drinks
    offerRe:
      /\b(abv|lager|ipa|pale\s+ale|stout|cider|prosecco|champagne|wine|gin|vodka|whisky|whiskey|rum|brandy|tequila|liqueur|cocktail|spritz|premix|hard\s+seltzer)\b/i,
    userOptInRe:
      /\b(beer|ale|lager|ipa|stout|cider|prosecco|champagne|wine|gin|vodka|whisky|whiskey|rum|brandy|tequila|liqueur|cocktail|spritz|alcohol|sherry|port)\b/i,
  },
];

const PLANT_MILK_TYPES = ['oat', 'almond', 'soya', 'soy', 'coconut', 'cashew', 'hazelnut', 'rice', 'pea', 'hemp'];
const PLANT_MILK_BRANDS_AND_TERMS = ['plant', 'mylk', 'barista', 'alpro', 'oatly', 'minor figures', 'plenish', 'rude health'];

/**
 * Per-staple disqualifying qualifiers: when the user's shopping item asks for the base staple
 * WITHOUT these qualifiers, an offer containing them is a different product and must be rejected.
 * @type {Record<string, string[]>}
 */
const STAPLE_DISQUALIFIERS = {
  milk: [
    'chocolate',
    'dairy milk',
    'cadbury',
    'galaxy',
    'lindt',
    'kinder',
    'milkybar',
    'shake',
    'milkshake',
    'latte',
    'cappuccino',
    'mocha',
    'coffee',
    'frappe',
    'espresso',
    'protein',
    'condensed',
    'evaporated',
    'powder',
    'powdered',
    'dried',
    'buttermilk',
    'kefir',
    'malted',
    'horlicks',
    'ovaltine',
    'biscuit',
    'cookie',
    'cake',
    'bar',
    'buttons',
    'truffle',
    'ice cream',
    'pudding',
    'mousse',
    'flavoured',
    'strawberry',
    'banana',
    'vanilla',
    'caramel',
    'fudge',
    'wafer',
  ],
  butter: [
    'peanut',
    'almond',
    'cashew',
    'hazelnut',
    'nut',
    'pistachio',
    'cocoa',
    'shea',
    'body',
    'chicken',
    'curry',
    'masala',
    'biscuit',
    'shortbread',
    'popcorn',
    'toffee',
    'scotch',
    'buttermilk',
    'butternut',
    'croissant',
    'brioche',
  ],
  cheese: [
    'cake',
    'cheesecake',
    'crisp',
    'crisps',
    'puff',
    'puffs',
    'cracker',
    'crackers',
    'biscuit',
    'sauce',
    'dip',
    'soup',
    'pizza',
    'mac',
    'macaroni',
    'pasta',
    'burger',
    'toastie',
    'sandwich',
    'nachos',
    'tortilla',
    'doritos',
    'pringles',
    'cheetos',
    'wotsits',
    'mini cheddars',
    'flavour',
  ],
  cream: [
    'ice',
    'cracker',
    'crackers',
    'cheese',
    'liqueur',
    'baileys',
    'salad',
    'soda',
    'egg',
    'creme',
    'biscuit',
    'cookie',
    'cake',
    'donut',
    'doughnut',
    'eclair',
    'chocolate',
    'soup',
    'pasta',
    'sauce',
    'curry',
    'shaving',
    'hand',
    'face',
    'body',
    'foot',
    'sun',
    'shower',
  ],
  bread: [
    'crumb',
    'crumbs',
    'breadcrumbs',
    'garlic',
    'ginger',
    'gingerbread',
    'shortbread',
    'stick',
    'sticks',
    'breadsticks',
    'pudding',
    'crouton',
    'croutons',
    'stuffing',
    'mix',
  ],
  sugar: [
    'zero',
    'free',
    'no added',
    'reduced',
    'less',
    'low',
    'cola',
    'coke',
    'pepsi',
    'fanta',
    'sprite',
    'squash',
    'cordial',
    'energy',
    'drink',
    'soda',
    'lemonade',
    'tonic',
    'tea',
    'coffee',
    'yogurt',
    'cereal',
    'beans',
    'ketchup',
    'jam',
    'chocolate',
    'gum',
    'mint',
    'sweets',
  ],
  chicken: [
    'stock',
    'cube',
    'cubes',
    'bouillon',
    'gravy',
    'soup',
    'noodle',
    'noodles',
    'ramen',
    'pot noodle',
    'super noodles',
    'seasoning',
    'rub',
    'marinade',
    'sauce',
    'flavour',
    'crisp',
    'crisps',
    'paste',
    'broth',
  ],
  beef: [
    'stock',
    'cube',
    'cubes',
    'bouillon',
    'gravy',
    'soup',
    'noodle',
    'noodles',
    'ramen',
    'seasoning',
    'rub',
    'marinade',
    'sauce',
    'flavour',
    'crisp',
    'crisps',
    'broth',
    'bovril',
  ],
  tomato: [
    'ketchup',
    'soup',
    'puree',
    'paste',
    'juice',
    'sauce',
    'salsa',
    'chutney',
    'relish',
    'crisp',
    'crisps',
    'cracker',
    'pizza',
    'beans',
  ],
  egg: [
    'chocolate',
    'creme',
    'mini',
    'easter',
    'kinder',
    'cadbury',
    'noodle',
    'noodles',
    'mayo',
    'mayonnaise',
    'fried rice',
    'custard',
    'tart',
    'scotch',
    'sandwich',
  ],
  pasta: ['sauce', 'bake', 'pesto', 'seasoning', 'salad', 'soup', 'pot'],
  rice: [
    'cake',
    'cakes',
    'pudding',
    'milk',
    'drink',
    'noodle',
    'noodles',
    'vinegar',
    'wine',
    'crisp',
    'crisps',
    'krispies',
    'cracker',
    'crackers',
    'paper',
    'flour',
  ],
  oil: ['baby', 'body', 'hair', 'bath', 'essential', 'massage', 'beard', 'cleansing', 'tanning', 'fish', 'cod liver', 'omega', 'capsule', 'motor'],
  water: ['micellar', 'coconut', 'rose', 'tonic', 'soda', 'vitamin', 'flavoured', 'squash', 'cordial', 'toilet', 'mouth', 'watermelon', 'watercress'],
  yogurt: ['coated', 'raisin', 'raisins', 'bar', 'biscuit', 'drink', 'smoothie', 'frozen', 'ice', 'pouch', 'dressing', 'dip', 'mint'],
  tea: ['tree', 'iced', 'ice', 'bubble', 'boba', 'cake', 'teacake', 'biscuit', 'towel', 'loaf', 'spoon', 'kombucha'],
  coffee: ['cake', 'creamer', 'whitener', 'liqueur', 'iced', 'frappe', 'chocolate', 'biscuit', 'syrup', 'filter', 'paper', 'mug'],
  apple: ['juice', 'cider', 'pie', 'crumble', 'sauce', 'vinegar', 'cake', 'tart', 'strudel', 'turnover', 'squash', 'drink', 'tea', 'bar', 'pouch', 'puree'],
  orange: ['juice', 'squash', 'cordial', 'marmalade', 'chocolate', 'terry', 'jaffa', 'cake', 'biscuit', 'soda', 'fanta', 'tango', 'drink', 'liqueur', 'blossom', 'curd'],
  lemon: ['juice', 'curd', 'lemonade', 'drizzle', 'cake', 'biscuit', 'tart', 'pie', 'tea', 'squash', 'drink', 'sorbet', 'bleach', 'washing', 'cleaner', 'spray', 'wipes'],
  honey: ['roast', 'mustard', 'nut', 'cereal', 'cornflakes', 'cheerios', 'granola', 'bar', 'ham', 'sausage', 'bbq', 'barbecue', 'sauce', 'glaze', 'dressing', 'honeycomb', 'chocolate', 'biscuit', 'tea', 'lozenge'],
  salt: ['crisp', 'crisps', 'nut', 'nuts', 'popcorn', 'pretzel', 'cracker', 'biscuit', 'caramel', 'chocolate', 'butter', 'bath', 'epsom', 'vinegar', 'pepper', 'chips', 'salted', 'dishwasher'],
  pepper: ['pepperoni', 'peppermint', 'crisp', 'crisps', 'sauce', 'gravy', 'salami', 'steak', 'soup', 'mayo', 'cheese'],
  chocolate: ['milk', 'milkshake', 'shake', 'hot', 'spread', 'biscuit', 'cookie', 'cake', 'cereal', 'porridge', 'oat', 'ice cream', 'yogurt', 'mousse', 'pudding', 'croissant', 'brioche', 'protein', 'drink', 'syrup', 'sauce'],
  oat: ['milk', 'drink', 'barista', 'alpro', 'oatly', 'cake', 'oatcake', 'oatcakes', 'biscuit', 'cookie', 'bar', 'flapjack', 'bread', 'cracker'],
  ham: ['burger', 'hamburger', 'soup', 'sandwich', 'pizza', 'pasta', 'pie', 'pasty', 'crisp', 'crisps', 'flavour', 'stock'],
  bacon: ['crisp', 'crisps', 'flavour', 'bits', 'sauce', 'soup', 'pasta', 'pie', 'sandwich', 'burger'],
  potato: ['crisp', 'crisps', 'waffle', 'waffles', 'chip', 'chips', 'fries', 'hash', 'croquette', 'soup', 'salad', 'gratin', 'gnocchi', 'starch', 'flour'],
  onion: ['crisp', 'crisps', 'ring', 'rings', 'bhaji', 'chutney', 'marmalade', 'gravy', 'soup', 'dip', 'sauce', 'powder', 'granules', 'salt', 'pickle', 'pickled', 'cracker', 'biscuit'],
  garlic: ['bread', 'baguette', 'dough', 'balls', 'butter', 'mayo', 'mayonnaise', 'sauce', 'dip', 'aioli', 'crisp', 'crisps', 'cracker', 'kiev', 'powder', 'granules', 'salt', 'paste', 'oil', 'naan', 'flatbread'],
};

function hasNormalizedPhrase(paddedNormText, phrase) {
  const clean = normalizeText(phrase);
  return Boolean(clean) && paddedNormText.includes(` ${clean} `);
}

function tokenizeNormalized(normText) {
  return new Set(
    normText
      .split(/\s+/)
      .flatMap((t) => {
        const clean = t.replace(/^'+|'+$/g, '');
        const noApos = clean.replace(/'/g, '');
        return noApos !== clean ? [clean, noApos] : [clean];
      })
      .filter((t) => t.length >= 2)
  );
}

function primaryProductClause(normTitle) {
  return normTitle.replace(/\b(?:with|in|flavour|flavoured|flavored|style)\b.*$/, '').trim() || normTitle;
}

function isDisqualifiedForItem(itemNorm, itemTokens, offerNorm, offerRaw) {
  const paddedItem = ` ${itemNorm} `;
  const paddedOffer = ` ${offerNorm} `;

  for (const cat of RESTRICTED_OFFER_CATEGORIES) {
    if (cat.offerRe.test(offerRaw) && !cat.userOptInRe.test(itemNorm)) {
      return true;
    }
  }

  for (const tok of itemTokens) {
    const singular = tok.endsWith('es') && STAPLE_DISQUALIFIERS[tok.slice(0, -2)]
      ? tok.slice(0, -2)
      : tok.endsWith('s') && STAPLE_DISQUALIFIERS[tok.slice(0, -1)]
        ? tok.slice(0, -1)
        : tok;

    const disqualifiers =
      singular === 'oat' && (hasNormalizedPhrase(paddedItem, 'milk') || hasNormalizedPhrase(paddedItem, 'drink'))
        ? undefined
        : STAPLE_DISQUALIFIERS[singular];
    if (disqualifiers) {
      for (const phrase of disqualifiers) {
        if (hasNormalizedPhrase(paddedOffer, phrase) && !hasNormalizedPhrase(paddedItem, phrase)) {
          return true;
        }
      }
    }

    if (singular === 'milk') {
      const userRequestedPlantMilk = PLANT_MILK_TYPES.some((t) => hasNormalizedPhrase(paddedItem, t)) ||
        hasNormalizedPhrase(paddedItem, 'plant') ||
        hasNormalizedPhrase(paddedItem, 'mylk');

      for (const plantType of PLANT_MILK_TYPES) {
        if (hasNormalizedPhrase(paddedOffer, plantType) && !hasNormalizedPhrase(paddedItem, plantType)) {
          return true;
        }
      }
      if (!userRequestedPlantMilk) {
        for (const term of PLANT_MILK_BRANDS_AND_TERMS) {
          if (hasNormalizedPhrase(paddedOffer, term) && !hasNormalizedPhrase(paddedItem, term)) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

/**
 * Find pre-shop brand cashback nudges for unchecked shopping list items that are NOT
 * already an exact match. Helps users pick a cashback-eligible brand before they shop.
 *
 * Strict product-type matching:
 * - Evaluates each eligible SKU individually (no cross-SKU token bleed)
 * - Blocks baby/formula, pet, toiletries/household, and alcohol offers unless explicitly requested
 * - Blocks derived/different-product offers for common staples (e.g. "milk" never matches
 *   baby formula, chocolate, milkshakes, or plant milks)
 * - Ignores secondary-ingredient clauses ("in tomato sauce", "with cheese") unless requested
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

  const offerEntries = safeOffers.map((offer) => {
    const skuTitles =
      Array.isArray(offer.validProducts) && offer.validProducts.length > 0
        ? offer.validProducts
        : [offer.productName];
    const offerRaw = [offer.productName, ...skuTitles, offer.notes].filter(Boolean).join(' ');
    const offerNorm = normalizeText(offerRaw);
    const productNorm = normalizeText(offer.productName || '');
    const productPrimary = primaryProductClause(productNorm);
    const skus = skuTitles.map((title) => {
      const fullNorm = normalizeText(title);
      const primaryNorm = primaryProductClause(fullNorm);
      return {
        fullTokens: tokenizeNormalized(`${productNorm} ${fullNorm}`),
        primaryTokens: tokenizeNormalized(`${productPrimary} ${primaryNorm}`),
      };
    });
    return { offer, offerRaw, offerNorm, skus };
  });

  for (let i = 0; i < safeList.length; i++) {
    const item = safeList[i];
    if (!item || typeof item.name !== 'string' || item.checked) continue;
    const key = item.id ?? `${item.name}_${i}`;
    if (exactMap[key]?.length) continue;

    const itemNorm = normalizeText(item.name);
    const itemTokens = extractCoreTokens(item.name).filter(
      (t) => t.length >= 3 && !GENERIC_SHOPPING_MODIFIERS.has(t) && !/^\d+$/.test(t)
    );
    if (itemTokens.length === 0) continue;

    const itemHasSecondaryClause = /\b(?:with|in|flavour|flavoured|flavored|style)\b/.test(itemNorm);

    const matched = offerEntries
      .filter(({ offerRaw, offerNorm, skus }) => {
        if (isDisqualifiedForItem(itemNorm, itemTokens, offerNorm, offerRaw)) return false;
        return skus.some(({ fullTokens, primaryTokens }) => {
          const targetTokens = itemHasSecondaryClause ? fullTokens : primaryTokens;
          return itemTokens.every((tok) => tokenPresentInCandidate(tok, targetTokens));
        });
      })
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
