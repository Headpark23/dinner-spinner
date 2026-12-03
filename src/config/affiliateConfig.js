/**
 * Central UK cashback platform configuration.
 * Replace the placeholder affiliateUrl values with your live referral/affiliate links.
 */

export const AFFILIATE_PLATFORMS = {
  shopmium: {
    id: 'shopmium',
    name: 'Shopmium',
    brandColor: '#D91B5C',
    affiliateUrl: 'https://www.shopmium.com/uk/referral/DINNERSPINNER',
    ctaText: 'Claim on Shopmium',
  },
  checkoutsmart: {
    id: 'checkoutsmart',
    name: 'CheckoutSmart',
    brandColor: '#0B6BCB',
    affiliateUrl: 'https://www.checkoutsmart.com/?ref=dinnerspinner',
    ctaText: 'Claim on CheckoutSmart',
  },
  jamdoughnut: {
    id: 'jamdoughnut',
    name: 'JamDoughnut',
    brandColor: '#6D28D9',
    affiliateUrl: 'https://jamdoughnut.com/?ref=dinnerspinner',
    ctaText: 'Claim on JamDoughnut',
  },
};

/**
 * Look up a platform config by key. Returns null if unknown.
 * @param {string} platformKey
 */
export function getPlatformConfig(platformKey) {
  if (!platformKey || typeof platformKey !== 'string') return null;
  return AFFILIATE_PLATFORMS[platformKey.toLowerCase()] ?? null;
}

export default AFFILIATE_PLATFORMS;
