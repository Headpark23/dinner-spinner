/**
 * Central UK affiliate & partner link configuration for:
 * - Live item-matched cashback apps: Shopmium, CheckoutSmart
 * - Any-receipt UK cashback apps: Shoppix, Storewards
 * - App-only grocery / receipt cashback apps: GreenJinn, TopCashback Snap & Save, Quidco ClickSnap
 * - Instant supermarket gift-card cashback: JamDoughnut
 * - Recipe boxes: Gousto, HelloFresh, Mindful Chef
 *
 * Set any VITE_AFFILIATE_*_URL environment variable (e.g. in Vercel) with your real
 * Awin / Impact / referral URL to monetise clicks without editing code.
 * androidPackage enables opening the installed Android app directly (falling back to affiliateUrl).
 * On iOS, standard HTTPS Universal Links open the installed app automatically without invalid-scheme alerts.
 */

/**
 * Safely read a Vite or Node environment variable URL override.
 * @param {string} key
 * @param {string} fallback
 * @returns {{ url: string, configured: boolean }}
 */
function resolveAffiliateUrl(key, fallback) {
  try {
    const viteEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env[key] : undefined;
    if (typeof viteEnv === 'string' && viteEnv.trim().startsWith('https://')) {
      return { url: viteEnv.trim(), configured: true };
    }
  } catch {
    // ignore
  }
  try {
    const nodeEnv = typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
    if (typeof nodeEnv === 'string' && nodeEnv.trim().startsWith('https://')) {
      return { url: nodeEnv.trim(), configured: true };
    }
  } catch {
    // ignore
  }
  return { url: fallback, configured: false };
}

function makePlatform(cfg) {
  const resolved = resolveAffiliateUrl(cfg.envKey, cfg.fallbackUrl);
  return {
    id: cfg.id,
    name: cfg.name,
    mode: cfg.mode,
    brandColor: cfg.brandColor,
    affiliateUrl: resolved.url,
    affiliateConfigured: resolved.configured,
    envKey: cfg.envKey,
    androidPackage: cfg.androidPackage,
    ctaText: cfg.ctaText,
    signupHighlight: cfg.signupHighlight,
    signupDetail: cfg.signupDetail,
    tagline: cfg.tagline,
    networkHint: cfg.networkHint,
  };
}

export const AFFILIATE_PLATFORMS = {
  shopmium: makePlatform({
    id: 'shopmium',
    name: 'Shopmium',
    mode: 'live-items',
    brandColor: '#D91B5C',
    envKey: 'VITE_AFFILIATE_SHOPMIUM_URL',
    fallbackUrl: 'https://www.shopmium.com/uk',
    androidPackage: 'com.shopmium',
    ctaText: 'Claim on Shopmium',
    signupHighlight: '£1 bonus',
    signupDetail: 'New users · 1st claim',
    tagline: 'Live UK supermarket offers — scan barcode & receipt for cashback.',
    networkHint: 'Shopmium UK Referral / Partner link',
  }),
  checkoutsmart: makePlatform({
    id: 'checkoutsmart',
    name: 'CheckoutSmart',
    mode: 'live-items',
    brandColor: '#0B6BCB',
    envKey: 'VITE_AFFILIATE_CHECKOUTSMART_URL',
    fallbackUrl: 'https://checkoutsmart.com/deals',
    androidPackage: 'com.checkoutsmart.checkoutsmart',
    ctaText: 'Claim on CheckoutSmart',
    signupHighlight: 'Up to 100% back',
    signupDetail: 'Live UK grocery deals',
    tagline: 'Live UK supermarket deals — upload till receipt on app or web.',
    networkHint: 'CheckoutSmart Partner / Referral link',
  }),
  shoppix: makePlatform({
    id: 'shoppix',
    name: 'Shoppix',
    mode: 'any-receipt',
    brandColor: '#0D9488',
    envKey: 'VITE_AFFILIATE_SHOPPIX_URL',
    fallbackUrl: 'https://www.shoppixapp.com/',
    androidPackage: 'com.kantarworldpanel.shoppix',
    ctaText: 'Upload on Shoppix',
    signupHighlight: 'Any receipt',
    signupDetail: 'PayPal & vouchers',
    tagline: 'Any UK supermarket receipt earns tokens towards PayPal or vouchers.',
    networkHint: 'Shoppix Referral link',
  }),
  storewards: makePlatform({
    id: 'storewards',
    name: 'Storewards',
    mode: 'any-receipt',
    brandColor: '#EA580C',
    envKey: 'VITE_AFFILIATE_STOREWARDS_URL',
    fallbackUrl: 'https://www.storewards.co/',
    androidPackage: 'com.storewards',
    ctaText: 'Upload on Storewards',
    signupHighlight: '+250 coins',
    signupDetail: 'New users · 1st receipt',
    tagline: 'Any UK grocery receipt earns coins redeemable for gift cards.',
    networkHint: 'Storewards Referral link',
  }),
  greenjinn: makePlatform({
    id: 'greenjinn',
    name: 'GreenJinn',
    mode: 'app-offers',
    brandColor: '#15803D',
    envKey: 'VITE_AFFILIATE_GREENJINN_URL',
    fallbackUrl: 'https://www.greenjinn.com/',
    androidPackage: 'com.greenjinn.greenjinn',
    ctaText: 'Check GreenJinn',
    signupHighlight: 'Up to 100% back',
    signupDetail: 'Weekly grocery coupons',
    tagline: 'App-only weekly supermarket coupons (often organic & healthy brands).',
    networkHint: 'GreenJinn Influencer / Referral link (greenjinn.com/influencer-referral)',
  }),
  topcashback: makePlatform({
    id: 'topcashback',
    name: 'TopCashback',
    mode: 'app-offers',
    brandColor: '#C026D3',
    envKey: 'VITE_AFFILIATE_TOPCASHBACK_URL',
    fallbackUrl: 'https://www.topcashback.co.uk/snapandsave/',
    androidPackage: 'com.topcashback.topcashbackuk',
    ctaText: 'Check TopCashback',
    signupHighlight: '£10 bonus',
    signupDetail: 'New users · Snap & Save',
    tagline: 'Supermarket receipt deals in Snap & Save plus online grocery cashback.',
    networkHint: 'TopCashback UK Affiliate (Awin) or Tell-a-Friend link',
  }),
  quidco: makePlatform({
    id: 'quidco',
    name: 'Quidco ClickSnap',
    mode: 'app-offers',
    brandColor: '#2563EB',
    envKey: 'VITE_AFFILIATE_QUIDCO_URL',
    fallbackUrl: 'https://www.quidco.com/clicksnap/',
    androidPackage: 'com.quidco',
    ctaText: 'Check Quidco ClickSnap',
    signupHighlight: '£10 bonus',
    signupDetail: 'New users · ClickSnap',
    tagline: 'In-store supermarket cashback offers inside the Quidco app.',
    networkHint: 'Quidco Affiliate (Awin/Impact) or Tell-a-Friend link',
  }),
  jamdoughnut: makePlatform({
    id: 'jamdoughnut',
    name: 'JamDoughnut',
    mode: 'gift-card',
    brandColor: '#6D28D9',
    envKey: 'VITE_AFFILIATE_JAMDOUGHNUT_URL',
    fallbackUrl: 'https://jamdoughnut.com/',
    androidPackage: 'com.jamdoughnut.app',
    ctaText: 'Save with JamDoughnut',
    signupHighlight: '£3 bonus',
    signupDetail: 'New users · 1st gift card',
    tagline: 'Stack instant cashback on supermarket gift cards for your next shop.',
    networkHint: 'JamDoughnut Referral / Partner link',
  }),
};

export const ANY_RECEIPT_PLATFORMS = [
  AFFILIATE_PLATFORMS.shoppix,
  AFFILIATE_PLATFORMS.storewards,
];

export const APP_ONLY_CASHBACK_PLATFORMS = [
  AFFILIATE_PLATFORMS.greenjinn,
  AFFILIATE_PLATFORMS.topcashback,
  AFFILIATE_PLATFORMS.quidco,
  AFFILIATE_PLATFORMS.jamdoughnut,
];

export const MEALKIT_AFFILIATES = {
  gousto: {
    id: 'gousto',
    name: 'Gousto',
    brandColor: '#E11D48',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_GOUSTO_URL',
      'https://www.gousto.co.uk/'
    ).url,
    ctaText: 'Claim Gousto offer',
  },
  hellofresh: {
    id: 'hellofresh',
    name: 'HelloFresh',
    brandColor: '#4D7C0F',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_HELLOFRESH_URL',
      'https://www.hellofresh.co.uk/'
    ).url,
    ctaText: 'Claim HelloFresh offer',
  },
  mindfulchef: {
    id: 'mindfulchef',
    name: 'Mindful Chef',
    brandColor: '#0F766E',
    affiliateUrl: resolveAffiliateUrl(
      'VITE_AFFILIATE_MINDFULCHEF_URL',
      'https://www.mindfulchef.com/'
    ).url,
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
 * Build a server-tracked outbound redirect URL via /api/deals/click for web clicks.
 * @param {{ id?: string, affiliateUrl?: string } | null | undefined} platform
 * @param {string} [overrideUrl]
 * @returns {string}
 */
export function buildTrackedCashbackUrl(platform, overrideUrl) {
  const target = (overrideUrl && overrideUrl.startsWith('https://'))
    ? overrideUrl
    : (platform?.affiliateUrl || '#');
  if (!target || target === '#') return '#';
  const params = new URLSearchParams({
    provider: platform?.id || 'cashback',
    channel: 'cashback',
    url: target,
  });
  return `/api/deals/click?${params.toString()}`;
}

/**
 * Resolve anchor props (`href`, `target`, `rel`) for a cashback platform so mobile devices
 * launch the installed native app when available and fall back to the affiliate web URL.
 * When `trackClicks` is true on non-Android clients, routes via `/api/deals/click`.
 * @param {{ id?: string, affiliateUrl: string, affiliateConfigured?: boolean, androidPackage?: string } | null | undefined} platform
 * @param {string} [userAgent]
 * @param {{ offerUrl?: string, trackClicks?: boolean }} [options]
 */
export function getPlatformLinkProps(
  platform,
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  options = {}
) {
  // Always prefer the configured affiliate/referral URL so commissions are attributed;
  // only fall back to offerUrl when no affiliate override is configured.
  const targetUrl =
    platform?.affiliateConfigured
      ? platform.affiliateUrl
      : (options?.offerUrl && options.offerUrl.startsWith('https://')
          ? options.offerUrl
          : platform?.affiliateUrl || '#');

  const isAndroid = /\bAndroid\b/i.test(userAgent || '');

  if (isAndroid && platform?.androidPackage && targetUrl !== '#') {
    return {
      href: buildAndroidIntentUrl(targetUrl, platform.androidPackage),
      target: undefined,
      rel: 'noopener noreferrer sponsored',
    };
  }

  return {
    href: options?.trackClicks ? buildTrackedCashbackUrl(platform, targetUrl) : targetUrl,
    target: '_blank',
    rel: 'noopener noreferrer sponsored',
  };
}

export default AFFILIATE_PLATFORMS;
