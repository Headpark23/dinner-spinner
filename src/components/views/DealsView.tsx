import React, { useEffect, useState } from 'react';
import { BadgePoundSterling, CalendarClock, Check, Copy, ExternalLink, Receipt, RefreshCw, Tag } from 'lucide-react';
import { AFFILIATE_PLATFORMS, getPlatformLinkProps } from '../../config/affiliateConfig.js';
import { buildAffiliateClickUrl, eligibilityLabel, type DeliveryDeal } from '../../utils/deliveryDeals';
import { Button, Card, Chip, PageHeader, cx } from '../ui';

interface LiveDealsPayload {
  deals?: DeliveryDeal[];
  liveConfigured?: boolean;
  liveCount?: number;
  updatedAt?: string;
}

function formatExpiry(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function isActiveLiveVoucher(deal: DeliveryDeal, nowMs: number): boolean {
  if (deal.source !== 'live') return false;
  if (deal.expiresAt) {
    const exp = Date.parse(deal.expiresAt);
    if (!Number.isNaN(exp) && exp <= nowMs) return false;
  }
  return true;
}

const VoucherCopyButton: React.FC<{ code: string }> = ({ code }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy voucher code ${code}`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-tomato/45 bg-tomato-soft/75 px-2.5 py-1.5 font-mono text-[12.5px] font-semibold text-tomato transition-colors hover:bg-tomato-soft"
    >
      <span>{code}</span>
      {copied ? <Check className="h-3.5 w-3.5 text-sage" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
};

/**
 * Deals Hub:
 * 1) Live non-expired UK vouchers from the Awin Publisher API (food, delivery & grocery).
 *    Never invents codes or links; pending programmes (Gousto 5070, Mindful Chef 7921) stay out until approved.
 * 2) Cashback on your receipt: Shopmium & JamDoughnut partner deep links with plain explanations.
 */
export const DealsView: React.FC = () => {
  const [liveVouchers, setLiveVouchers] = useState<DeliveryDeal[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/deals/today');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: LiveDealsPayload = await res.json();
      const nowMs = Date.now();
      const active = (Array.isArray(json.deals) ? json.deals : []).filter((d) => isActiveLiveVoucher(d, nowMs));
      setLiveVouchers(active);
      setUpdatedAt(json.updatedAt || null);
    } catch {
      setError('Could not load live partner vouchers just now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const receiptPartners = [
    {
      platform: AFFILIATE_PLATFORMS.shopmium,
      explanation:
        'Scan your supermarket receipt in the Shopmium app to earn cashback on featured grocery products. Opens via our partner link.',
      badge: 'Receipt cashback',
    },
    {
      platform: AFFILIATE_PLATFORMS.jamdoughnut,
      explanation:
        'Buy instant supermarket gift cards in JamDoughnut before you pay to earn cashback on your shop. Opens via our partner link.',
      badge: 'Gift-card cashback',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Save on dinner"
        title="Deals & cashback"
        subtitle="Live UK food, delivery and grocery vouchers plus receipt cashback apps."
        action={
          <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cx('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      {/* Section 1: Live Awin vouchers */}
      <section aria-label="Live partner vouchers" className="space-y-2.5">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="flex items-center gap-1.5 font-display text-[20px] font-semibold text-ink">
            <Tag className="h-4.5 w-4.5 text-tomato" aria-hidden="true" /> Live vouchers
          </h2>
          {updatedAt && (
            <span className="text-[11.5px] text-ink-3">
              Checked {new Date(updatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>

        {loading && liveVouchers.length === 0 ? (
          <Card className="p-4 text-[13.5px] text-ink-2">Checking live UK food and delivery vouchers…</Card>
        ) : error ? (
          <Card className="p-4 text-[13.5px] text-tomato">{error}</Card>
        ) : liveVouchers.length === 0 ? (
          <Card className="p-4">
            <p className="text-[14px] font-semibold text-ink">No live partner vouchers right now</p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
              We only show verified, active vouchers from our approved UK food, delivery and grocery partners — we never invent codes. Check back soon or use the cashback links below.
            </p>
          </Card>
        ) : (
          <ul className="space-y-2.5">
            {liveVouchers.map((deal) => {
              const expiry = formatExpiry(deal.expiresAt);
              const href = buildAffiliateClickUrl(deal);
              return (
                <li key={deal.id}>
                  <Card className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="eyebrow text-tomato">{deal.providerName}</p>
                        <p className="mt-0.5 font-display text-[17.5px] leading-snug font-semibold text-ink">
                          {deal.headline}
                        </p>
                      </div>
                      <Chip tone="outline">Ad</Chip>
                    </div>
                    {deal.detail && <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{deal.detail}</p>}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip tone={deal.eligibility === 'everyone' ? 'sage' : 'neutral'}>
                          {eligibilityLabel(deal.eligibility)}
                        </Chip>
                        {deal.minSpend && <Chip tone="outline">{deal.minSpend}</Chip>}
                        {expiry && (
                          <span className="inline-flex items-center gap-1 text-[12px] text-ink-3">
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" /> Expires {expiry}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {deal.code && <VoucherCopyButton code={deal.code} />}
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            className="inline-flex h-9 items-center gap-1 rounded-xl bg-tomato px-3 text-[12.5px] font-semibold text-white hover:opacity-95"
                          >
                            Use deal <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Section 2: Cashback on your receipt (Shopmium & JamDoughnut deep links) */}
      <section aria-label="Cashback on your receipt" className="space-y-2.5">
        <div className="px-1">
          <h2 className="flex items-center gap-1.5 font-display text-[20px] font-semibold text-ink">
            <Receipt className="h-4.5 w-4.5 text-sage" aria-hidden="true" /> Cashback on your receipt
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-2">
            Direct links to UK cashback apps — open the app to see today’s eligible products or gift cards.
          </p>
        </div>

        <ul className="space-y-2.5">
          {receiptPartners.map(({ platform, explanation, badge }) => {
            const linkProps = getPlatformLinkProps(platform, undefined, { trackClicks: true });
            return (
              <li key={platform.id}>
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white"
                          style={{ background: platform.brandColor }}
                        >
                          <BadgePoundSterling className="h-4 w-4" />
                        </span>
                        <h3 className="font-display text-[18px] font-semibold text-ink">{platform.name}</h3>
                        <Chip tone="sage">{badge}</Chip>
                      </div>
                      <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{explanation}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                    <span className="text-[12px] font-medium text-ink-3">
                      {platform.signupHighlight} · {platform.signupDetail}
                    </span>
                    <a
                      href={linkProps.href}
                      target={linkProps.target}
                      rel={linkProps.rel}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-paper px-3 text-[12.5px] font-semibold text-ink hover:border-line-strong hover:bg-sunk"
                    >
                      {platform.ctaText} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>

        <p className="px-1 text-[11.5px] leading-relaxed text-ink-3">
          Partner links: Dinner Spinner may earn a commission if you sign up or shop via these links, at no extra cost to you.
        </p>
      </section>
    </div>
  );
};
