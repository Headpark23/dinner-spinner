import React, { useEffect, useState } from 'react';
import {
  BadgePoundSterling,
  CalendarClock,
  Check,
  ChevronRight,
  ExternalLink,
  Info,
  Receipt,
  Store,
  WifiOff,
  X,
} from 'lucide-react';
import { getPlatformConfig, getPlatformLinkProps } from '../config/affiliateConfig.js';
import {
  formatGBP,
  formatPlatformList,
  formatUkExpiryDate,
  type CashbackOffer,
  type MatchedShoppingItem,
} from '../utils/matchOffersToList.js';
import { Sheet, cx } from './ui';

const AFFILIATE_DISCLOSURE =
  'Dinner Spinner may earn a small commission if you sign up via this link, at no cost to you.';

const RECEIPT_DONE_KEY = 'ds_cashback_receipt_done_v1';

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
  if (totalSavings <= 0 || matchedCount <= 0) return null;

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
          {formatGBP(totalSavings)} in cashback available on this shop
        </p>
        <p className="text-[12px] font-medium text-sage">
          {matchedCount === 1
            ? '1 item matched · tap its green badge for details'
            : `${matchedCount} items matched · tap any green badge for details`}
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
 * Thumb-friendly green pill badge rendered next to a matched shopping list item.
 */
export const CashbackItemBadge: React.FC<{
  offer: CashbackOffer;
  extraCount?: number;
  onClick: () => void;
}> = ({ offer, extraCount = 0, onClick }) => {
  const platform = getPlatformConfig(offer.platform);
  const platformName = platform?.name ?? offer.platform;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${formatGBP(offer.cashbackAmount)} cashback on ${platformName} for ${offer.productName}. View offer details`}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sage/35 bg-sage-soft px-3 py-1.5 text-[12.5px] font-bold leading-none text-sage transition-[transform,background-color,border-color] duration-150 hover:border-sage/60 hover:bg-sage/15 active:scale-[0.98] tabular-nums"
    >
      <BadgePoundSterling className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      <span>
        {formatGBP(offer.cashbackAmount)} back • {platformName}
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
}> = ({ isOpen, onClose, itemName, offers }) => {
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
  const linkProps = getPlatformLinkProps(platform);
  const ctaText = platform?.ctaText ?? `Claim on ${platformName}`;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Cashback offer"
      subtitle={`Matched to “${itemName}” on your shopping list`}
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
                  {formatGBP(offer.cashbackAmount)} • {p?.name ?? offer.platform}
                </button>
              );
            })}
          </div>
        )}

        {/* Prominent cashback summary */}
        <div className="rounded-2xl border border-sage/30 bg-sage-soft/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-baseline gap-1.5 font-display text-[30px] font-bold leading-none text-sage tabular-nums">
              {formatGBP(activeOffer.cashbackAmount)}
              <span className="font-sans text-[14px] font-semibold text-sage">back</span>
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

          <div className="mt-3 grid gap-2.5 border-t border-line pt-3 text-[13.5px]">
            <div className="flex items-start gap-2 text-ink-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
              <span>
                <span className="font-semibold text-ink">Expires:</span>{' '}
                {formatUkExpiryDate(activeOffer.expiryDate)}
              </span>
            </div>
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

        {/* Primary affiliate CTA (opens native app if installed, falls back to web URL) */}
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
 * ticked-off shopping list item has a cashback match.
 */
export const ReceiptReminderBar: React.FC<{
  checkedSavings: number;
  platformNames: string[];
  onOpen: () => void;
}> = ({ checkedSavings, platformNames, onOpen }) => {
  if (checkedSavings <= 0 || platformNames.length === 0) return null;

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
          Keep your paper receipt! You have{' '}
          <span className="font-bold underline decoration-white/50 underline-offset-2 tabular-nums">
            {formatGBP(checkedSavings)}
          </span>{' '}
          to claim on {platformsText}.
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

  // Unique platforms involved in the current receipt checklist for quick claim links.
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
      subtitle={`Photograph these on your paper receipt to claim ${formatGBP(checkedSavings)} on ${formatPlatformList(platformNames)}.`}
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
                      {formatGBP(bestOffer.cashbackAmount)} back • {platformName}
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
            <div className="grid gap-2">
              {uniquePlatforms.map((platform) => {
                const linkProps = getPlatformLinkProps(platform);
                return (
                  <a
                    key={platform.id}
                    href={linkProps.href}
                    target={linkProps.target}
                    rel={linkProps.rel}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold text-white shadow-xs transition-opacity hover:opacity-95"
                    style={{ backgroundColor: platform.brandColor }}
                  >
                    <span>{platform.ctaText}</span>
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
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
