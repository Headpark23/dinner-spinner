import React, { useEffect, useState } from 'react';
import {
  BadgePoundSterling,
  CalendarClock,
  Check,
  ChevronRight,
  ExternalLink,
  Info,
  Receipt,
  Sparkles,
  Store,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ANY_RECEIPT_PLATFORMS,
  APP_ONLY_CASHBACK_PLATFORMS,
  getPlatformConfig,
  getPlatformLinkProps,
} from '../config/affiliateConfig.js';
import {
  formatGBP,
  formatOfferReward,
  formatPlatformList,
  formatUkExpiryDate,
  type CashbackOffer,
  type MatchedShoppingItem,
} from '../utils/matchOffersToList.js';
import { Sheet, cx } from './ui';

const AFFILIATE_DISCLOSURE =
  'Partner links: Dinner Spinner may earn a commission if you sign up or claim via these links, at no cost to you.';

const RECEIPT_DONE_KEY = 'ds_cashback_receipt_done_v1';

export interface ReceiptCashbackSummary {
  storeName?: string;
  receiptDate?: string;
  addedCounts: { fridge: number; cupboard: number; freezer: number };
  offersChecked: number;
  sources: { platform: string; ok: boolean; count: number; error?: string }[];
  matchedItems: MatchedShoppingItem[];
  totalSavings: number;
  matchedPlatforms: string[];
}

function readReceiptDoneIds(): string[] {
  try {
    const raw = localStorage.getItem(RECEIPT_DONE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeReceiptDoneIds(ids: string[]) {
  try {
    localStorage.setItem(RECEIPT_DONE_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  return online;
}

/**
 * Compact, dismissible green savings banner at the top of the shopping list.
 */
export const CashbackSavingsBanner: React.FC<{
  totalSavings: number;
  matchedCount: number;
  onDismiss: () => void;
}> = ({ totalSavings, matchedCount, onDismiss }) => {
  if (matchedCount <= 0) return null;

  return (
    <div
      role="status"
      className="fade-up flex items-center gap-2.5 rounded-2xl border border-sage/30 bg-sage-soft px-3.5 py-2.5 text-sage shadow-[0_2px_10px_-4px_rgba(51,98,68,0.22)]"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sage text-white shadow-xs"
      >
        <BadgePoundSterling className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-bold leading-snug text-ink tabular-nums">
          {totalSavings > 0
            ? `${formatGBP(totalSavings)} in live cashback matched on this shop`
            : `${matchedCount} live cashback ${matchedCount === 1 ? 'offer' : 'offers'} matched`}
        </p>
        <p className="text-[12px] font-medium text-sage">
          {matchedCount === 1
            ? '1 exact item matched · tap its green badge for details'
            : `${matchedCount} exact items matched · tap any green badge for details`}
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss cashback banner"
        className="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sage/80 transition-colors hover:bg-sage/10 hover:text-sage"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

/**
 * Compact, dismissible pre-shop brand tip banner shown at the top of the shopping list
 * when generic items can be swapped to a live cashback-eligible brand before shopping.
 */
export const CashbackPreShopBanner: React.FC<{
  nudgeCount: number;
  potentialSavings: number;
  onDismiss: () => void;
}> = ({ nudgeCount, potentialSavings, onDismiss }) => {
  if (nudgeCount <= 0) return null;

  return (
    <div
      role="status"
      className="fade-up flex items-center gap-2.5 rounded-2xl border border-saffron/35 bg-saffron-soft px-3.5 py-2.5 text-ink shadow-[0_2px_10px_-4px_rgba(156,100,14,0.18)]"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron text-white shadow-xs"
      >
        <Sparkles className="h-4.5 w-4.5" strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-snug text-ink tabular-nums">
          {potentialSavings > 0
            ? `Switch & save up to ${formatGBP(potentialSavings)} before you shop`
            : `${nudgeCount} cashback brand ${nudgeCount === 1 ? 'tip' : 'tips'} before you shop`}
        </p>
        <p className="text-[12px] font-medium text-ink-2">
          Tap a gold tip below to swap to the cashback brand, then scan your till receipt.
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss pre-shop cashback tips"
        className="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-3 transition-colors hover:bg-black/5 hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

/**
 * Pre-shop brand suggestion pill rendered under a generic shopping list item
 * (e.g. "Milk" -> "Cashback tip: buy Arla Big Milk 250ml · 50% off").
 */
export const CashbackBrandNudgeBadge: React.FC<{
  offer: CashbackOffer;
  extraCount?: number;
  onClick: () => void;
}> = ({ offer, extraCount = 0, onClick }) => {
  const platform = getPlatformConfig(offer.platform);
  const platformName = platform?.name ?? offer.platform;
  const reward = formatOfferReward(offer);
  const suggested = offer.validProducts?.[0] || offer.productName;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Cashback tip: buy ${suggested} for ${reward} on ${platformName}. View details`}
      className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-saffron/40 bg-saffron-soft px-3 py-1.5 text-left text-[12px] font-semibold leading-snug text-ink transition-[transform,background-color,border-color] duration-150 hover:border-saffron/70 hover:bg-saffron/15 active:scale-[0.98]"
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-saffron" strokeWidth={2.2} aria-hidden="true" />
      <span className="truncate">
        <span className="font-bold text-saffron">Cashback tip:</span> buy {suggested} ({reward} · {platformName})
      </span>
      {extraCount > 0 && (
        <span className="shrink-0 rounded-full bg-saffron px-1.5 py-0.5 text-[10px] font-bold text-white">
          +{extraCount}
        </span>
      )}
    </button>
  );
};

/**
 * Thumb-friendly green pill badge rendered next to a matched shopping list item.
 */
export const CashbackItemBadge: React.FC<{
  offer: CashbackOffer;
  extraCount?: number;
  onClick: () => void;
}> = ({ offer, extraCount = 0, onClick }) => {
  const platform = getPlatformConfig(offer.platform);
  const platformName = platform?.name ?? offer.platform;
  const reward = formatOfferReward(offer);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${reward} cashback on ${platformName} for ${offer.productName}. View offer details`}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sage/35 bg-sage-soft px-3 py-1.5 text-[12.5px] font-bold leading-none text-sage transition-[transform,background-color,border-color] duration-150 hover:border-sage/60 hover:bg-sage/15 active:scale-[0.98] tabular-nums"
    >
      <BadgePoundSterling className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      <span>
        {reward} back • {platformName}
      </span>
      {extraCount > 0 && (
        <span className="rounded-full bg-sage px-1.5 py-0.5 text-[10.5px] font-bold text-white">
          +{extraCount}
        </span>
      )}
    </button>
  );
};

/**
 * Offer details bottom sheet / modal opened when tapping an item's cashback badge.
 */
export const CashbackOfferSheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  itemName: string;
  offers: CashbackOffer[];
  isNudge?: boolean;
  onSwapItem?: (targetProductName: string) => void;
}> = ({ isOpen, onClose, itemName, offers, isNudge = false, onSwapItem }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    setSelectedIndex(0);
  }, [itemName, offers, isOpen]);

  const activeOffer = offers[selectedIndex] ?? offers[0] ?? null;
  if (!activeOffer) return null;

  const platform = getPlatformConfig(activeOffer.platform);
  const platformName = platform?.name ?? activeOffer.platform;
  const brandColor = platform?.brandColor ?? '#336244';
  const linkProps = getPlatformLinkProps(platform, undefined, {
    offerUrl: activeOffer.offerUrl,
    trackClicks: true,
  });
  const ctaText = platform?.ctaText ?? `Claim on ${platformName}`;
  const reward = formatOfferReward(activeOffer);
  const exactSku = activeOffer.validProducts?.[0] || activeOffer.productName;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={isNudge ? 'Pre-shop cashback tip' : 'Cashback offer'}
      subtitle={
        isNudge
          ? `Buy this exact brand instead of “${itemName}” to earn cashback on your receipt`
          : `Exact match for “${itemName}”`
      }
      labelledBy="cashback-offer-sheet-title"
    >
      <div className="space-y-4">
        {offers.length > 1 && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Matched cashback offers">
            {offers.map((offer, idx) => {
              const p = getPlatformConfig(offer.platform);
              const active = idx === selectedIndex;
              return (
                <button
                  key={offer.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedIndex(idx)}
                  className={cx(
                    'min-h-10 rounded-full px-3.5 text-[13px] font-semibold transition-colors tabular-nums',
                    active
                      ? 'bg-sage text-white shadow-xs'
                      : 'border border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'
                  )}
                >
                  {formatOfferReward(offer)} • {p?.name ?? offer.platform}
                </button>
              );
            })}
          </div>
        )}

        {/* Prominent cashback summary */}
        <div className="rounded-2xl border border-sage/30 bg-sage-soft/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-baseline gap-1.5 font-display text-[28px] font-bold leading-none text-sage tabular-nums">
              {reward}
              {!activeOffer.isFreebie && (
                <span className="font-sans text-[14px] font-semibold text-sage">back</span>
              )}
            </span>
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-[12.5px] font-bold text-white shadow-xs"
              style={{ backgroundColor: brandColor }}
            >
              {platformName}
            </span>
          </div>
          <p className="mt-3 text-[17px] font-semibold leading-snug text-ink">
            {activeOffer.productName}
          </p>
        </div>

        {/* Eligible supermarkets */}
        <div className="space-y-2 rounded-2xl border border-line bg-card p-4">
          <p className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-wide text-ink-3">
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            Eligible supermarkets
          </p>
          {activeOffer.validSupermarkets.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {activeOffer.validSupermarkets.map((market) => (
                <li
                  key={market}
                  className="rounded-full border border-line bg-sunk/70 px-3 py-1 text-[13px] font-semibold text-ink"
                >
                  {market}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-ink-2">Check eligible retailers inside {platformName}.</p>
          )}

          <div className="mt-3 grid gap-2.5 border-t border-line pt-3 text-[13.5px]">
            {activeOffer.expiryDate && (
              <div className="flex items-start gap-2 text-ink-2">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-ink">Expires:</span>{' '}
                  {formatUkExpiryDate(activeOffer.expiryDate)}
                </span>
              </div>
            )}
            {activeOffer.notes && (
              <div className="flex items-start gap-2 text-ink-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-ink">Important:</span> {activeOffer.notes}
                </span>
              </div>
            )}
          </div>
        </div>

        {!isOnline && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-saffron/30 bg-saffron-soft px-3.5 py-2.5 text-[13px] font-medium text-ink"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
            You’re offline right now. Keep your paper receipt and claim once you have signal.
          </p>
        )}

        {isNudge && onSwapItem && (
          <button
            type="button"
            onClick={() => {
              onSwapItem(exactSku);
              onClose();
            }}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-sage/40 bg-sage px-4 py-2.5 text-[14.5px] font-bold text-white shadow-xs transition-opacity hover:opacity-95 active:translate-y-px"
          >
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <span className="truncate">Swap list item to “{exactSku}”</span>
          </button>
        )}

        {/* Primary affiliate CTA (opens native app if installed, falls back to tracked web URL) */}
        <a
          href={linkProps.href}
          target={linkProps.target}
          rel={linkProps.rel}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-bold text-white shadow-[0_6px_18px_-6px_rgba(28,22,17,0.35)] transition-[transform,opacity] duration-150 hover:opacity-95 active:translate-y-px"
          style={{ backgroundColor: brandColor }}
        >
          <span>{ctaText}</span>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>

        <p className="text-center text-[11.5px] leading-relaxed text-ink-3">
          {AFFILIATE_DISCLOSURE}
        </p>
      </div>
    </Sheet>
  );
};

/**
 * Sticky "At the Till" receipt reminder footer bar shown when at least one
 * ticked-off shopping list item has a live cashback match.
 */
export const ReceiptReminderBar: React.FC<{
  checkedSavings: number;
  platformNames: string[];
  onOpen: () => void;
}> = ({ checkedSavings, platformNames, onOpen }) => {
  if (platformNames.length === 0) return null;

  const platformsText = formatPlatformList(platformNames);

  return (
    <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 pt-2">
      <button
        type="button"
        onClick={onOpen}
        className="fade-up flex min-h-[58px] w-full items-center gap-3 rounded-2xl border border-white/15 bg-sage px-4 py-3 text-left text-white shadow-[0_10px_28px_-6px_rgba(28,22,17,0.38)] transition-[transform,opacity] duration-150 hover:opacity-95 active:scale-[0.99]"
      >
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"
        >
          <Receipt className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <span className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug">
          Keep your paper receipt!{' '}
          {checkedSavings > 0 ? (
            <>
              You have{' '}
              <span className="font-bold underline decoration-white/50 underline-offset-2 tabular-nums">
                {formatGBP(checkedSavings)}
              </span>{' '}
              to claim on {platformsText}.
            </>
          ) : (
            <>Live cashback offers matched on {platformsText}.</>
          )}
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 opacity-85" aria-hidden="true" />
      </button>
    </div>
  );
};

/**
 * Quick "At the Till" receipt checklist modal showing only the ticked-off
 * matched items the user needs to photograph on their paper receipt.
 */
export const ReceiptChecklistSheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  checkedMatches: MatchedShoppingItem[];
  checkedSavings: number;
  platformNames: string[];
  onSelectOffer: (itemName: string, offers: CashbackOffer[]) => void;
}> = ({ isOpen, onClose, checkedMatches, checkedSavings, platformNames, onSelectOffer }) => {
  const [doneIds, setDoneIds] = useState<string[]>(() => readReceiptDoneIds());
  const isOnline = useOnlineStatus();

  const toggleDone = (offerId: string) => {
    setDoneIds((prev) => {
      const next = prev.includes(offerId) ? prev.filter((id) => id !== offerId) : [...prev, offerId];
      writeReceiptDoneIds(next);
      return next;
    });
  };

  const uniquePlatforms = Array.from(
    new Map(
      checkedMatches
        .map((m) => getPlatformConfig(m.bestOffer.platform))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => [p.id, p])
    ).values()
  );

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Receipt checklist"
      subtitle={
        checkedSavings > 0
          ? `Photograph these on your paper receipt to claim ${formatGBP(checkedSavings)} on ${formatPlatformList(platformNames)}.`
          : `Photograph these on your paper receipt to claim on ${formatPlatformList(platformNames)}.`
      }
      labelledBy="receipt-checklist-sheet-title"
    >
      <div className="space-y-4">
        {!isOnline && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-saffron/30 bg-saffron-soft px-3.5 py-2.5 text-[13px] font-medium text-ink"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
            Offline mode — your checklist is saved on this phone until you’re back on signal.
          </p>
        )}

        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {checkedMatches.map(({ item, offers, bestOffer }) => {
            const platform = getPlatformConfig(bestOffer.platform);
            const platformName = platform?.name ?? bestOffer.platform;
            const isDone = doneIds.includes(bestOffer.id);

            return (
              <li key={item.id} className="flex items-start gap-2 p-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  onClick={() => toggleDone(bestOffer.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 py-0.5 text-left"
                >
                  <span
                    className={cx(
                      'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                      isDone ? 'border-sage bg-sage text-white' : 'border-line-strong bg-paper'
                    )}
                  >
                    {isDone && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cx(
                        'block text-[15px] font-semibold leading-snug text-ink',
                        isDone && 'text-ink-3 line-through'
                      )}
                    >
                      {bestOffer.productName}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-ink-2">
                      List item: {item.name}
                    </span>
                    {bestOffer.notes && (
                      <span className="mt-1 block text-[12px] text-ink-3">{bestOffer.notes}</span>
                    )}
                    <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-2.5 py-0.5 text-[12px] font-bold text-sage tabular-nums">
                      {formatOfferReward(bestOffer)} • {platformName}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectOffer(item.name, offers);
                  }}
                  aria-label={`View offer details for ${bestOffer.productName}`}
                  className="min-h-11 shrink-0 rounded-xl px-2.5 text-[12.5px] font-semibold text-sage hover:bg-sage-soft"
                >
                  Details
                </button>
              </li>
            );
          })}
        </ul>

        {uniquePlatforms.length > 0 && (
          <div className="space-y-2">
            <p className="eyebrow px-1">Open cashback apps</p>
            <div className="grid grid-cols-2 gap-2">
              {uniquePlatforms.map((platform) => {
                const linkProps = getPlatformLinkProps(platform, undefined, { trackClicks: true });
                return (
                  <a
                    key={platform.id}
                    href={linkProps.href}
                    target={linkProps.target}
                    rel={linkProps.rel}
                    className="flex min-h-[54px] flex-col justify-center gap-0.5 rounded-xl px-3 py-2 text-left text-white shadow-xs transition-[transform,opacity] hover:opacity-95 active:scale-[0.98]"
                    style={{ backgroundColor: platform.brandColor }}
                  >
                    <span className="flex items-center justify-between gap-1 text-[13px] font-bold leading-tight">
                      <span className="truncate">{platform.name}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                    </span>
                    {platform.signupHighlight && (
                      <span className="inline-flex w-fit items-center rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-bold leading-none text-white tabular-nums">
                        {platform.signupHighlight}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-center text-[11.5px] leading-relaxed text-ink-3">
          {AFFILIATE_DISCLOSURE}
        </p>
      </div>
    </Sheet>
  );
};

/**
 * Post-receipt-upload modal showing:
 * 1. Kitchen stock added (Fridge, Cupboard, Freezer)
 * 2. Exact item-level cashback matches from live Shopmium & CheckoutSmart feeds
 * 3. Any-receipt UK cashback apps (Shoppix, Storewards) where EVERY supermarket receipt earns
 * 4. App-only UK grocery cashback & supermarket gift-card partners (GreenJinn, TopCashback, Quidco, JamDoughnut)
 */
export const ReceiptCashbackSheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  summary: ReceiptCashbackSummary | null;
  onSelectOffer: (itemName: string, offers: CashbackOffer[]) => void;
}> = ({ isOpen, onClose, summary, onSelectOffer }) => {
  if (!summary) return null;

  const { storeName, receiptDate, addedCounts, offersChecked, matchedItems, totalSavings, matchedPlatforms } = summary;
  const totalAdded = addedCounts.fridge + addedCounts.cupboard + addedCounts.freezer;
  const parts: string[] = [];
  if (addedCounts.fridge > 0) parts.push(`${addedCounts.fridge} fridge`);
  if (addedCounts.cupboard > 0) parts.push(`${addedCounts.cupboard} cupboard`);
  if (addedCounts.freezer > 0) parts.push(`${addedCounts.freezer} freezer`);

  const uniqueMatchedPlatforms = Array.from(
    new Map(
      matchedItems
        .map((m) => getPlatformConfig(m.bestOffer.platform))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => [p.id, p])
    ).values()
  );

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Receipt cashback check"
      subtitle={
        storeName
          ? `${storeName}${receiptDate ? ` · ${formatUkExpiryDate(receiptDate)}` : ''} · ${totalAdded} ${totalAdded === 1 ? 'item' : 'items'} stocked (${parts.join(', ') || 'none'})`
          : `${totalAdded} ${totalAdded === 1 ? 'item' : 'items'} added to your kitchen (${parts.join(', ') || 'none'})`
      }
      labelledBy="receipt-cashback-sheet-title"
    >
      <div className="space-y-4">
        {/* Exact Item Matches from Live Feeds */}
        {matchedItems.length > 0 ? (
          <div className="space-y-3">
            <div className="rounded-2xl border border-sage/30 bg-sage-soft p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sage text-white shadow-xs">
                  <BadgePoundSterling className="h-6 w-6" strokeWidth={2.2} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[22px] font-bold leading-tight text-ink tabular-nums">
                    {totalSavings > 0
                      ? `${formatGBP(totalSavings)} exact cashback matched`
                      : `${matchedItems.length} exact cashback ${matchedItems.length === 1 ? 'match' : 'matches'}`}
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-medium text-sage">
                    Verified against {offersChecked} live UK offers ({formatPlatformList(matchedPlatforms)})
                  </p>
                </div>
              </div>
            </div>

            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
              {matchedItems.map(({ item, offers, bestOffer }) => {
                const platform = getPlatformConfig(bestOffer.platform);
                const platformName = platform?.name ?? bestOffer.platform;
                return (
                  <li key={item.id} className="flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-semibold leading-snug text-ink">
                        {bestOffer.productName}
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-2">
                        Receipt: {item.name}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-full bg-sage-soft px-2.5 py-0.5 text-[12px] font-bold text-sage tabular-nums">
                          {formatOfferReward(bestOffer)} • {platformName}
                        </span>
                        {bestOffer.expiryDate && (
                          <span className="text-[11.5px] text-ink-3">
                            Ends {formatUkExpiryDate(bestOffer.expiryDate)}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectOffer(item.name, offers)}
                      className="min-h-10 shrink-0 rounded-xl border border-sage/35 bg-sage-soft px-3 text-[12.5px] font-bold text-sage hover:bg-sage/15"
                    >
                      Claim
                    </button>
                  </li>
                );
              })}
            </ul>

            {uniqueMatchedPlatforms.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {uniqueMatchedPlatforms.map((platform) => {
                  const linkProps = getPlatformLinkProps(platform, undefined, { trackClicks: true });
                  return (
                    <a
                      key={platform.id}
                      href={linkProps.href}
                      target={linkProps.target}
                      rel={linkProps.rel}
                      className="flex min-h-[54px] flex-col justify-center gap-0.5 rounded-xl px-3 py-2 text-left text-white shadow-xs transition-[transform,opacity] hover:opacity-95 active:scale-[0.98]"
                      style={{ backgroundColor: platform.brandColor }}
                    >
                      <span className="flex items-center justify-between gap-1 text-[13px] font-bold leading-tight">
                        <span className="truncate">{platform.name}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                      </span>
                      {platform.signupHighlight && (
                        <span className="inline-flex w-fit items-center rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-bold leading-none text-white tabular-nums">
                          {platform.signupHighlight}
                        </span>
                      )}
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-line bg-card p-4">
            <p className="text-[14.5px] font-semibold text-ink">
              No exact item cashback matches today
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
              {offersChecked > 0
                ? `Checked ${offersChecked} live UK offers on Shopmium & CheckoutSmart. Only exact brand, pack-size, and supermarket matches are shown.`
                : 'Live Shopmium & CheckoutSmart feeds could not be reached right now.'}
            </p>
          </div>
        )}

        {/* Any-Receipt Cashback Apps — compact side-by-side buttons with signup bonus highlight */}
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-ink-3">
            <Sparkles className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
            Earn on any UK supermarket receipt
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ANY_RECEIPT_PLATFORMS.map((platform) => {
              const linkProps = getPlatformLinkProps(platform, undefined, { trackClicks: true });
              return (
                <a
                  key={platform.id}
                  href={linkProps.href}
                  target={linkProps.target}
                  rel={linkProps.rel}
                  className="group flex flex-col justify-between gap-1.5 rounded-xl border border-line bg-card px-3 py-2.5 text-left transition-[transform,border-color,box-shadow] hover:border-line-strong hover:shadow-xs active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: platform.brandColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-[13px] font-bold text-ink">{platform.name}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-3 group-hover:text-ink" aria-hidden="true" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="inline-flex items-center rounded-full bg-sage px-2 py-0.5 text-[11px] font-bold leading-none text-white tabular-nums">
                      {platform.signupHighlight}
                    </span>
                    {platform.signupDetail && (
                      <span className="truncate text-[10.5px] text-ink-3">{platform.signupDetail}</span>
                    )}
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        {/* App-only grocery cashback & next-shop gift card apps — compact side-by-side buttons */}
        <div className="space-y-1.5">
          <p className="px-1 text-[11.5px] font-semibold uppercase tracking-wide text-ink-3">
            More UK cashback apps &amp; sign-up bonuses
          </p>
          <div className="grid grid-cols-2 gap-2">
            {APP_ONLY_CASHBACK_PLATFORMS.map((platform) => {
              const linkProps = getPlatformLinkProps(platform, undefined, { trackClicks: true });
              const hasCashBonus = /^£\d|^\+\d/.test(platform.signupHighlight || '');
              return (
                <a
                  key={platform.id}
                  href={linkProps.href}
                  target={linkProps.target}
                  rel={linkProps.rel}
                  className="group flex flex-col justify-between gap-1.5 rounded-xl border border-line bg-card px-3 py-2.5 text-left transition-[transform,border-color,box-shadow] hover:border-line-strong hover:shadow-xs active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: platform.brandColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-[13px] font-bold text-ink">{platform.name}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-3 group-hover:text-ink" aria-hidden="true" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className={cx(
                        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none tabular-nums',
                        hasCashBonus ? 'bg-sage text-white' : 'bg-sage-soft text-sage'
                      )}
                    >
                      {platform.signupHighlight}
                    </span>
                    {platform.signupDetail && (
                      <span className="truncate text-[10.5px] text-ink-3">{platform.signupDetail}</span>
                    )}
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        <p className="text-center text-[11.5px] leading-relaxed text-ink-3">
          {AFFILIATE_DISCLOSURE}
        </p>
      </div>
    </Sheet>
  );
};
