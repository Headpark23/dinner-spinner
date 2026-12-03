import ukCashbackOffers from '../data/ukCashbackOffers.json';
import { getPlatformConfig } from '../config/affiliateConfig.js';

/**
 * @typedef {Object} CashbackOffer
 * @property {string} id
 * @property {string} productName
 * @property {string[]} keywords
 * @property {number} cashbackAmount
 * @property {string} platform
 * @property {string[]} validSupermarkets
 * @property {string} expiryDate
 * @property {string} notes
 * @property {{brands: string[], variants: string[], packSizes: string[], requiredTerms?: string[], excludedTerms?: string[]}} [verification]
 */

/**
 * @typedef {Object} ShoppingListItemLike
 * @property {string} id
 * @property {string} name
 * @property {boolean} [checked]
 * @property {string} [quantity]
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
 */

/**
 * Normalise product wording and pack-size notation for exact phrase checks.
 * @param {string} value
 * @returns {string}
 */
function normalizeText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[’]/g, "'")
    .replace(/(\d)\s*[x×]\s*(\d)/g, '$1x$2')
    .replace(/(\d)\s+(kg|g|ml|l)\b/g, '$1$2')
    .replace(/[^a-z0-9%'+]+/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Returns true only when the list item supplies enough structured evidence to
 * verify the offer's brand, accepted variant, and pack size. Offers without
 * verification metadata are deliberately not treated as confirmed savings.
 * @param {string} itemName
 * @param {CashbackOffer} offer
 * @param {string} [itemQuantity]
 * @returns {boolean}
 */
export function offerMatchesItem(itemName, offer, itemQuantity = '') {
  const candidate = normalizeText(`${itemName || ''} ${itemQuantity || ''}`);
  const verification = offer?.verification;
  if (!candidate || !verification) return false;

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

/**
 * Compute unique-offer potential savings across a set of matched shopping items.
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
 * Matches Dinner Spinner shopping list items against UK cashback offers.
 * @param {ShoppingListItemLike[]} shoppingList
 * @param {CashbackOffer[]} [offers]
 * @returns {CashbackMatchResult}
 */
export function matchOffersToList(shoppingList, offers = ukCashbackOffers) {
  const safeList = Array.isArray(shoppingList) ? shoppingList : [];
  const safeOffers = Array.isArray(offers) ? offers : [];

  /** @type {Record<string, CashbackOffer[]>} */
  const matchesByItemId = {};
  /** @type {MatchedShoppingItem[]} */
  const matchedItems = [];
  /** @type {MatchedShoppingItem[]} */
  const checkedMatchedItems = [];

  for (const item of safeList) {
    if (!item || typeof item.name !== 'string') continue;

    const matched = safeOffers
      .filter((offer) => offerMatchesItem(item.name, offer, item.quantity))
      .sort((a, b) => (Number(b.cashbackAmount) || 0) - (Number(a.cashbackAmount) || 0));

    if (matched.length === 0) continue;

    const key = item.id ?? item.name;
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

  const platformNameSet = new Set();
  for (const entry of checkedMatchedItems) {
    const config = getPlatformConfig(entry.bestOffer.platform);
    platformNameSet.add(config ? config.name : entry.bestOffer.platform);
  }

  return {
    matchesByItemId,
    matchedItems,
    totalPotentialSavings,
    checkedMatchedItems,
    checkedPotentialSavings,
    checkedPlatformNames: Array.from(platformNameSet),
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
