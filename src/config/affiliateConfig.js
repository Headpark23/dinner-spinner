/**
 * Central UK affiliate & partner link configuration for:
 * - Cashback apps: Shopmium, CheckoutSmart, JamDoughnut
 * - Recipe boxes: Gousto, HelloFresh, Mindful Chef
 *
 * Override any link via Vercel/Vite env vars (VITE_AFFILIATE_*_URL) without editing code,
 * or replace the fallback placeholder URLs below directly.
 * androidPackage enables opening the installed Android app directly (falling back to affiliateUrl).
 * On iOS, standard HTTPS Universal Links open the installed app automatically without invalid-scheme alerts.
 */

/**
 * Safely read a Vite or Node environment variable URL override.
 * @param {string} key
 * @param {string} fallback
 * @returns {string}
 */
function resolveAffiliateUrl(key, fallback) {
  try {
    const viteEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env[key] : undefined;
    if (typeof viteEnv === 'string' && viteEnv.trim().startsWith('https://')) {
      return viteEnv.trim();
    }
  } catch {
    // ignore
  }
  try {
    const nodeEnv = typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
    if (typeof nodeEnv === 'string' && nodeEnv.trim().startsWith('https://')) {
      return nodeEnv.trim();
    }
  } catch {
    // ignore
  }
  return fallback;
}

export const AFFILIATE_PLATFORMS = {
  shopmium: {
    id: 'shopmium',
    name: 'Shopmium',
    brandColor: '#D91B5C',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_SHOPMIUM_URL',
      'https://www.shopmium.com/uk/referral/DINNERSPINNER'
    ),
    androidPackage: 'com.shopmium',
    ctaText: 'Claim on Shopmium',
  },
  checkoutsmart: {
    id: 'checkoutsmart',
    name: 'CheckoutSmart',
    brandColor: '#0B6BCB',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_CHECKOUTSMART_URL',
      'https://www.checkoutsmart.com/?ref=dinnerspinner'
    ),
    androidPackage: 'com.checkoutsmart.checkoutsmart',
    ctaText: 'Claim on CheckoutSmart',
  },
  jamdoughnut: {
    id: 'jamdoughnut',
    name: 'JamDoughnut',
    brandColor: '#6D28D9',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_JAMDOUGHNUT_URL',
      'https://jamdoughnut.com/?ref=dinnerspinner'
    ),
    androidPackage: 'com.jamdoughnut.app',
    ctaText: 'Claim on JamDoughnut',
  },
};

export const MEALKIT_AFFILIATES = {
  gousto: {
    id: 'gousto',
    name: 'Gousto',
    brandColor: '#E11D48',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_GOUSTO_URL',
      'https://www.gousto.co.uk/?ref=dinnerspinner'
    ),
    ctaText: 'Claim Gousto offer',
  },
  hellofresh: {
    id: 'hellofresh',
    name: 'HelloFresh',
    brandColor: '#4D7C0F',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_HELLOFRESH_URL',
      'https://www.hellofresh.co.uk/?ref=dinnerspinner'
    ),
    ctaText: 'Claim HelloFresh offer',
  },
  mindfulchef: {
    id: 'mindfulchef',
    name: 'Mindful Chef',
    brandColor: '#0F766E',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_MINDFULCHEF_URL',
      'https://www.mindfulchef.com/?ref=dinnerspinner'
    ),
    ctaText: 'Claim Mindful Chef offer',
  },
};

/**
 * Look up a cashback platform config by key. Returns null if unknown.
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
