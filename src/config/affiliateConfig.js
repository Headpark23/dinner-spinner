/**
 * Central UK cashback platform configuration.
 * Replace the placeholder affiliateUrl values with your live referral/affiliate links.
 * androidPackage enables opening the installed Android app directly (falling back to affiliateUrl).
 * On iOS, standard HTTPS Universal Links open the installed app automatically without invalid-scheme alerts.
 */

export const AFFILIATE_PLATFORMS = {
  shopmium: {
    id: 'shopmium',
    name: 'Shopmium',
    brandColor: '#D91B5C',
    affiliateUrl: 'https://www.shopmium.com/uk/referral/DINNERSPINNER',
    androidPackage: 'com.shopmium',
    ctaText: 'Claim on Shopmium',
  },
  checkoutsmart: {
    id: 'checkoutsmart',
    name: 'CheckoutSmart',
    brandColor: '#0B6BCB',
    affiliateUrl: 'https://www.checkoutsmart.com/?ref=dinnerspinner',
    androidPackage: 'com.checkoutsmart.checkoutsmart',
    ctaText: 'Claim on CheckoutSmart',
  },
  jamdoughnut: {
    id: 'jamdoughnut',
    name: 'JamDoughnut',
    brandColor: '#6D28D9',
    affiliateUrl: 'https://jamdoughnut.com/?ref=dinnerspinner',
    androidPackage: 'com.jamdoughnut.app',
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

/**
 * Build an Android intent:// URI that launches the installed native app
 * and falls back seamlessly to the affiliate web URL if the app is not installed.
 * @param {string} affiliateUrl
 * @param {string} [androidPackage]
 * @returns {string}
 */
export function buildAndroidIntentUrl(affiliateUrl, androidPackage) {
  if (!affiliateUrl || !androidPackage) return affiliateUrl || '#';
  try {
    const parsed = new URL(affiliateUrl);
    const scheme = parsed.protocol.replace(':', '') || 'https';
    const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    const fallback = encodeURIComponent(affiliateUrl);
    return `intent://${hostAndPath}#Intent;scheme=${scheme};package=${androidPackage};S.browser_fallback_url=${fallback};end`;
  } catch {
    return affiliateUrl;
  }
}

/**
 * Resolve anchor props (`href`, `target`, `rel`) for a cashback platform so mobile devices
 * launch the installed native app when available and fall back to the affiliate web URL.
 * @param {{ affiliateUrl: string, androidPackage?: string } | null | undefined} platform
 * @param {string} [userAgent]
 */
export function getPlatformLinkProps(
  platform,
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
) {
  const affiliateUrl = platform?.affiliateUrl || '#';
  const isAndroid = /\bAndroid\b/i.test(userAgent || '');

  if (isAndroid && platform?.androidPackage && affiliateUrl !== '#') {
    return {
      href: buildAndroidIntentUrl(affiliateUrl, platform.androidPackage),
      target: undefined,
      rel: 'noopener noreferrer sponsored',
    };
  }

  return {
    href: affiliateUrl,
    target: '_blank',
    rel: 'noopener noreferrer sponsored',
  };
}

export default AFFILIATE_PLATFORMS;
