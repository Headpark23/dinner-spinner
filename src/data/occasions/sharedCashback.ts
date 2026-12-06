import type { OccasionCashbackPlay } from '../../types/occasion';

/**
 * Build a tailored 6-step UK grocery cashback stack for any occasion.
 * All platformIds map directly to `AFFILIATE_PLATFORMS` in `src/config/affiliateConfig.js`.
 */
export function buildUkCashbackStack(opts: {
  occasionLabel: string;
  shopmiumFocus: string;
  checkoutSmartFocus: string;
  greenJinnFocus: string;
  topCashbackFocus: string;
  shopmiumEst?: number;
  checkoutSmartEst?: number;
  greenJinnEst?: number;
  topCashbackEst?: number;
}): OccasionCashbackPlay[] {
  return [
    {
      id: 'play-jamdoughnut',
      platformId: 'jamdoughnut',
      stepNumber: 1,
      title: 'Pay with an instant supermarket gift card',
      howItWorks:
        'Buy a Tesco, Sainsbury’s, Asda, Morrisons, M&S or Waitrose e-gift card in JamDoughnut right before paying at the till or online.',
      bestFor: `Your entire ${opts.occasionLabel} shop (stacks with Clubcard/Nectar prices)`,
      typicalSavingLabel: '2%–4.5% instant back',
      estPercent: 3.2,
    },
    {
      id: 'play-shopmium',
      platformId: 'shopmium',
      stepNumber: 2,
      title: 'Claim live item rebates on Shopmium',
      howItWorks:
        'Check eligible brands before you shop, then scan the product barcode and upload your supermarket receipt.',
      bestFor: opts.shopmiumFocus,
      typicalSavingLabel: '£2–£10 per shop',
      estFlatGbp: opts.shopmiumEst ?? 4.0,
    },
    {
      id: 'play-checkoutsmart',
      platformId: 'checkoutsmart',
      stepNumber: 3,
      title: 'Stack CheckoutSmart supermarket deals',
      howItWorks:
        'Upload the same till receipt to claim separate UK grocery offers (up to 100% cashback on featured lines).',
      bestFor: opts.checkoutSmartFocus,
      typicalSavingLabel: '£2–£6 per shop',
      estFlatGbp: opts.checkoutSmartEst ?? 2.5,
    },
    {
      id: 'play-greenjinn',
      platformId: 'greenjinn',
      stepNumber: 4,
      title: 'Check GreenJinn weekly coupons',
      howItWorks:
        'Unlock app-only grocery coupons before heading to Tesco, Sainsbury’s or Waitrose.',
      bestFor: opts.greenJinnFocus,
      typicalSavingLabel: '£1.50–£5 per shop',
      estFlatGbp: opts.greenJinnEst ?? 2.0,
    },
    {
      id: 'play-topcashback',
      platformId: 'topcashback',
      stepNumber: 5,
      title: 'Online delivery slot & Snap & Save',
      howItWorks:
        'Click through TopCashback before booking an online grocery delivery slot and check Snap & Save for receipt promos.',
      bestFor: opts.topCashbackFocus,
      typicalSavingLabel: '£2–£8 on delivery',
      estFlatGbp: opts.topCashbackEst ?? 2.5,
    },
    {
      id: 'play-shoppix',
      platformId: 'shoppix',
      stepNumber: 6,
      title: 'Snap every receipt on Shoppix & Storewards',
      howItWorks:
        'Photograph your till receipt in any-receipt apps to earn tokens towards PayPal or gift cards on every shop.',
      bestFor: 'Top-up ice, drinks & last-minute supermarket runs',
      typicalSavingLabel: 'Any UK receipt',
      estFlatGbp: 0.5,
    },
  ];
}
