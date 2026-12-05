import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useDinner } from '../context/DinnerContext';
import type { OwnerStatsSnapshot } from '../server/ownerStats';
import { Button, Card, Sheet, cx } from './ui';

type DashboardTab = 'overview' | 'affiliates' | 'users' | 'system';

const SECRET_STORAGE_KEY = 'ds_owner_secret_v1';

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const KpiTile: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'sage' | 'saffron' | 'tomato';
}> = ({ label, value, sub, tone = 'default' }) => (
  <div className="rounded-2xl border border-line bg-card p-3">
    <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{label}</p>
    <p
      className={cx(
        'mt-1 font-display text-[24px] leading-none font-bold tabular-nums',
        tone === 'sage'
          ? 'text-sage'
          : tone === 'saffron'
            ? 'text-saffron'
            : tone === 'tomato'
              ? 'text-tomato'
              : 'text-ink'
      )}
    >
      {value}
    </p>
    {sub && <p className="mt-1 truncate text-[11.5px] text-ink-3">{sub}</p>}
  </div>
);

export const OwnerStatsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { householdCode, authHeaders } = useDinner();
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [stats, setStats] = useState<OwnerStatsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingLinks, setCheckingLinks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSecret, setNeedsSecret] = useState(false);
  const [secretInput, setSecretInput] = useState(() => {
    try {
      return sessionStorage.getItem(SECRET_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const loadStats = useCallback(
    async (opts?: { checkLinks?: boolean; refresh?: boolean; secretOverride?: string }) => {
      const checkLinks = Boolean(opts?.checkLinks);
      if (checkLinks) setCheckingLinks(true);
      else setLoading(true);
      setError(null);

      try {
        const qs = new URLSearchParams();
        if (checkLinks) qs.set('checkLinks', '1');
        if (opts?.refresh) qs.set('refresh', '1');
        const headers: Record<string, string> = householdCode ? { ...authHeaders() } : {};
        const secret = (opts?.secretOverride ?? secretInput).trim();
        if (secret) headers['x-owner-secret'] = secret;

        const url = `/api/owner/stats${qs.toString() ? `?${qs.toString()}` : ''}`;
        const res = await fetch(url, { headers });
        const json = await res.json().catch(() => ({}));
        if (res.status === 403) {
          setNeedsSecret(true);
          setStats(null);
          setError(json?.error || 'Owner access required.');
          return;
        }
        if (!res.ok) {
          setError(json?.error || `Failed to load stats (${res.status}).`);
          return;
        }
        setNeedsSecret(false);
        setStats(json as OwnerStatsSnapshot);
        if (secret) {
          try {
            sessionStorage.setItem(SECRET_STORAGE_KEY, secret);
          } catch {
            // ignore
          }
        }
      } catch {
        setError('Could not reach the stats server. Check your connection.');
      } finally {
        setLoading(false);
        setCheckingLinks(false);
      }
    },
    [householdCode, authHeaders, secretInput]
  );

  useEffect(() => {
    if (isOpen) {
      void loadStats();
    }
  }, [isOpen, loadStats]);

  const exportJson = () => {
    if (!stats) return;
    const blob = new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dinner-spinner-owner-stats-${stats.generatedAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxDailyHits = stats
    ? Math.max(1, ...stats.traffic.dailySeries.map((d) => d.hits))
    : 1;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Owner stats dashboard"
      subtitle={
        stats
          ? `Updated ${formatDateTime(stats.generatedAt)} · ${stats.server.storageBackend === 'redis' ? 'Upstash Redis' : 'Local store'}`
          : 'Users, traffic hits, affiliate link health & live feeds.'
      }
      labelledBy="owner-stats-title"
    >
      <div className="space-y-4">
        {needsSecret && (
          <Card className="p-4">
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-tomato" />
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-semibold text-ink">Owner access required</p>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  Sign into an owner household listed in <code className="rounded bg-sunk px-1 py-0.5 text-[12px]">PRO_OWNER_EMAILS</code>, or enter your{' '}
                  <code className="rounded bg-sunk px-1 py-0.5 text-[12px]">OWNER_DASHBOARD_SECRET</code>.
                </p>
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadStats({ secretOverride: secretInput });
                  }}
                >
                  <input
                    type="password"
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder="Owner dashboard secret"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-[14px] text-ink focus:border-line-strong focus:outline-none"
                  />
                  <Button type="submit" variant="primary" size="sm" disabled={loading || !secretInput.trim()}>
                    Unlock
                  </Button>
                </form>
              </div>
            </div>
          </Card>
        )}

        {error && !needsSecret && (
          <div role="alert" className="flex items-center gap-2 rounded-2xl border border-tomato/30 bg-tomato-soft/70 p-3 text-[13.5px] text-tomato">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {stats && (
          <>
            {stats.authMode === 'local-dev' && (
              <div className="flex items-start gap-2 rounded-2xl border border-saffron/35 bg-saffron-soft/70 px-3 py-2 text-[12.5px] text-ink">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-saffron" />
                <span>
                  Local dev access active. Set <code className="font-mono text-[11.5px]">PRO_OWNER_EMAILS</code> or{' '}
                  <code className="font-mono text-[11.5px]">OWNER_DASHBOARD_SECRET</code> in Vercel to lock this to you in production.
                </span>
              </div>
            )}

            {/* Top actions & tab switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label="Dashboard sections" className="flex flex-wrap gap-1 rounded-2xl bg-sunk p-1">
                {(
                  [
                    { id: 'overview', label: 'Overview', icon: Activity },
                    { id: 'affiliates', label: 'Affiliates', icon: Link2 },
                    { id: 'users', label: 'Users', icon: Users },
                    { id: 'system', label: 'System', icon: Server },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(item.id)}
                      className={cx(
                        'inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-semibold transition-colors',
                        active ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={loading || checkingLinks}
                  onClick={() => void loadStats({ checkLinks: tab === 'affiliates', refresh: tab === 'affiliates' })}
                >
                  <RefreshCw className={cx('h-3.5 w-3.5', (loading || checkingLinks) && 'animate-spin')} />
                  Refresh
                </Button>
                <Button variant="secondary" size="sm" onClick={exportJson} title="Download full JSON report">
                  <Download className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {tab === 'overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <KpiTile
                    label="Households"
                    value={stats.users.totalHouseholds}
                    sub={`+${stats.users.newHouseholds7d} last 7d · ${stats.users.googleUsers} Google`}
                  />
                  <KpiTile
                    label="Active (7d)"
                    value={stats.users.activeHouseholds7d}
                    sub={`${stats.users.activeHouseholds24h} in 24h · ${stats.users.activeHouseholds30d} in 30d`}
                    tone="sage"
                  />
                  <KpiTile
                    label="Hits (7d)"
                    value={stats.traffic.hitsLast7d}
                    sub={`${stats.traffic.hitsToday} today · ${stats.traffic.totalHits} total`}
                  />
                  <KpiTile
                    label="Affiliate clicks"
                    value={stats.affiliates.totalClicks}
                    sub={`${stats.affiliates.clicksLast7d} last 7d · ${stats.affiliates.configuredCount}/${stats.affiliates.totalLinks} live`}
                    tone="saffron"
                  />
                  <KpiTile
                    label="Dinners cooked"
                    value={stats.users.totalDinnersCooked}
                    sub={`${stats.users.monthlyAiScansTotal} AI scans this month`}
                  />
                  <KpiTile
                    label="Error rate"
                    value={`${stats.traffic.errorRatePct}%`}
                    sub={`${stats.traffic.totalErrors} 4xx/5xx responses`}
                    tone={stats.traffic.errorRatePct > 5 ? 'tomato' : 'sage'}
                  />
                </div>

                {/* 14-day daily hits chart */}
                <Card className="p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-ink">Daily hits (last 14 days)</p>
                    <span className="text-[11.5px] text-ink-3 tabular-nums">30d total: {stats.traffic.hitsLast30d}</span>
                  </div>
                  <div className="mt-3 flex h-24 items-end gap-1" aria-label="14-day hit chart">
                    {stats.traffic.dailySeries.map((day) => {
                      const pct = Math.max(day.hits > 0 ? 10 : 3, Math.round((day.hits / maxDailyHits) * 100));
                      return (
                        <div key={day.date} className="group flex flex-1 flex-col items-center gap-1">
                          <div
                            title={`${day.date}: ${day.hits} hits, ${day.errors} errors, ${day.affiliateClicks} affiliate clicks`}
                            className="flex h-20 w-full items-end"
                          >
                            <div
                              style={{ height: `${pct}%` }}
                              className={cx(
                                'w-full rounded-t-md transition-all',
                                day.hits > 0 ? 'bg-tomato/85 group-hover:bg-tomato' : 'bg-line/70'
                              )}
                            />
                          </div>
                          <span className="text-[9.5px] text-ink-3 tabular-nums">{day.date.slice(8)}</span>
                        </div>
                      );
                    })}
                  </div>
                </Card>

                {/* Plans & Feature adoption */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Card className="p-3.5">
                    <p className="text-[13.5px] font-semibold text-ink">Plan breakdown</p>
                    <dl className="mt-2.5 space-y-1.5 text-[13px]">
                      {[
                        ['Owner', stats.users.plans.owner, 'text-tomato'],
                        ['Pro (active)', stats.users.plans.pro, 'text-sage'],
                        ['Pro (trial)', stats.users.plans.trialing, 'text-saffron'],
                        ['Lifetime', stats.users.plans.lifetime, 'text-sage'],
                        ['Free', stats.users.plans.free, 'text-ink-2'],
                      ].map(([label, val, cls]) => (
                        <div key={String(label)} className="flex items-center justify-between">
                          <dt className="text-ink-2">{label}</dt>
                          <dd className={cx('font-bold tabular-nums', String(cls))}>{val}</dd>
                        </div>
                      ))}
                    </dl>
                  </Card>

                  <Card className="p-3.5">
                    <p className="text-[13.5px] font-semibold text-ink">Feature adoption</p>
                    <div className="mt-2.5 space-y-2 text-[12.5px]">
                      {(
                        [
                          ['Shopping list', stats.users.featureAdoption.shopping],
                          ['Fridge stock', stats.users.featureAdoption.fridge],
                          ['Freezer', stats.users.featureAdoption.freezer],
                          ['Cook history', stats.users.featureAdoption.cookLog],
                          ['Takeaways', stats.users.featureAdoption.takeaways],
                          ['Push alerts', stats.users.pushEnabledHouseholds],
                        ] as const
                      ).map(([label, count]) => {
                        const denom = Math.max(1, stats.users.totalHouseholds);
                        const pct = Math.round((count / denom) * 100);
                        return (
                          <div key={label}>
                            <div className="flex justify-between text-ink-2">
                              <span>{label}</span>
                              <span className="font-semibold text-ink tabular-nums">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunk">
                              <div className="h-full rounded-full bg-sage" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                </div>

                {/* Top API routes */}
                <Card className="p-3.5">
                  <p className="text-[13.5px] font-semibold text-ink">Top endpoints</p>
                  {stats.traffic.topRoutes.length === 0 ? (
                    <p className="mt-2 text-[13px] text-ink-3">No hits recorded yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line text-[12.5px]">
                      {stats.traffic.topRoutes.map((r) => (
                        <li key={r.route} className="flex items-center justify-between py-1.5">
                          <code className="truncate font-mono text-ink-2">{r.route}</code>
                          <span className="ml-2 shrink-0 font-bold text-ink tabular-nums">{r.hits}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}

            {tab === 'affiliates' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-card p-3">
                  <div className="text-[13px]">
                    <p className="font-semibold text-ink">
                      {stats.affiliates.configuredCount}/{stats.affiliates.totalLinks} monetised URLs configured
                    </p>
                    <p className="text-[12px] text-ink-3">
                      {stats.affiliates.totalClicks} tracked clicks · {stats.affiliates.healthyCount} healthy ·{' '}
                      {stats.affiliates.brokenCount} broken
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={checkingLinks}
                    onClick={() => void loadStats({ checkLinks: true, refresh: true })}
                  >
                    <RefreshCw className={cx('h-3.5 w-3.5', checkingLinks && 'animate-spin')} />
                    {checkingLinks ? 'Testing links…' : 'Test all links'}
                  </Button>
                </div>

                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                  {stats.affiliates.links.map((link) => {
                    const p = link.probe;
                    const statusBadge =
                      p.status === 'ok' || p.status === 'redirect' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                          <CheckCircle2 className="h-3 w-3" /> {p.httpStatus} · {p.latencyMs}ms
                        </span>
                      ) : p.status === 'warn' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-saffron">
                          <AlertTriangle className="h-3 w-3" /> {p.httpStatus || 'Warn'}
                        </span>
                      ) : p.status === 'broken' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-tomato-soft px-2 py-0.5 text-[11px] font-semibold text-tomato">
                          <XCircle className="h-3 w-3" /> {p.error || 'Broken'}
                        </span>
                      ) : (
                        <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-3">
                          Not tested
                        </span>
                      );

                    return (
                      <li key={`${link.category}-${link.id}`} className="space-y-1.5 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[14px] font-semibold text-ink">{link.name}</span>
                              <span className="rounded-full bg-sunk px-2 py-0.5 text-[10.5px] font-medium text-ink-3">
                                {link.category}
                              </span>
                              <span
                                className={cx(
                                  'rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                                  link.configured ? 'bg-sage-soft text-sage' : 'bg-saffron-soft text-saffron'
                                )}
                              >
                                {link.configured ? 'Affiliate URL' : 'Fallback URL'}
                              </span>
                              {!link.allowlisted && (
                                <span className="rounded-full bg-tomato-soft px-2 py-0.5 text-[10.5px] font-semibold text-tomato">
                                  Not allowlisted
                                </span>
                              )}
                            </div>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[12px] text-ink-3 hover:text-tomato hover:underline"
                            >
                              <span className="truncate">{link.url}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                            {!link.configured && (
                              <p className="text-[11px] text-ink-3">
                                Set <code className="font-mono text-ink-2">{link.envKey}</code> to earn commissions.
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            {statusBadge}
                            <span className="text-[11.5px] font-semibold text-ink-2 tabular-nums">
                              {link.clicks} {link.clicks === 1 ? 'click' : 'clicks'}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {tab === 'users' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <KpiTile label="Total households" value={stats.users.totalHouseholds} />
                  <KpiTile label="Google sign-ins" value={stats.users.googleUsers} />
                  <KpiTile label="Push devices" value={stats.users.pushSubscriptions} sub={`${stats.users.pushEnabledHouseholds} households`} />
                  <KpiTile label="New (7d)" value={stats.users.newHouseholds7d} sub={`${stats.users.newHouseholds30d} in 30d`} tone="sage" />
                  <KpiTile label="Active (24h)" value={stats.users.activeHouseholds24h} sub={`${stats.users.activeHouseholds7d} in 7d`} />
                  <KpiTile label="AI scans (month)" value={stats.users.monthlyAiScansTotal} />
                </div>

                <Card className="p-3.5">
                  <p className="text-[13.5px] font-semibold text-ink">Recent households</p>
                  {stats.users.recentHouseholds.length === 0 ? (
                    <p className="mt-2 text-[13px] text-ink-3">No households stored yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line text-[12.5px]">
                      {stats.users.recentHouseholds.map((h) => (
                        <li key={h.idMasked} className="flex items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <code className="font-mono font-semibold text-ink">{h.idMasked}</code>
                              <span className="rounded-full bg-sunk px-2 py-0.5 text-[10.5px] font-semibold text-ink-2 uppercase">
                                {h.plan}
                              </span>
                            </div>
                            <p className="text-[11.5px] text-ink-3">
                              Joined {formatShortDate(h.createdAt)} · Active {formatShortDate(h.lastActiveAt)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <p className="font-semibold text-ink">{h.dinnersCooked} cooked</p>
                            <p className="text-[11px] text-ink-3">{h.aiScansThisMonth} AI scans</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}

            {tab === 'system' && (
              <div className="space-y-3">
                <Card className="p-3.5">
                  <p className="text-[13.5px] font-semibold text-ink">Live feeds</p>
                  <div className="mt-2.5 space-y-2 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-ink-2">UK Cashback offers</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {stats.feeds.cashback.totalOffers} live · {formatDateTime(stats.feeds.cashback.fetchedAt)}
                      </span>
                    </div>
                    {stats.feeds.cashback.sources.map((src) => (
                      <div key={src.platform} className="flex items-center justify-between pl-3 text-[12px]">
                        <span className="capitalize text-ink-2">{src.platform}</span>
                        <span className={cx('font-semibold', src.ok ? 'text-sage' : 'text-tomato')}>
                          {src.ok ? `${src.count} offers` : src.error || 'Error'}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-line pt-2">
                      <span className="text-ink-2">Delivery deals</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {stats.feeds.deals.liveCount} Awin + {stats.feeds.deals.calendarCount} calendar
                      </span>
                    </div>
                  </div>
                </Card>

                <Card className="p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[13.5px] font-semibold text-ink">Server & configuration</p>
                    <span className="text-[12px] text-ink-3 tabular-nums">
                      Uptime {formatUptime(stats.server.uptimeSeconds)}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12.5px]">
                    {(
                      [
                        ['Gemini AI', stats.server.configFlags.gemini],
                        ['Stripe Billing', stats.server.configFlags.stripe],
                        ['Upstash Redis', stats.server.configFlags.redis],
                        ['Google Sign-In', stats.server.configFlags.googleSignIn],
                        ['Web Push', stats.server.configFlags.webPush],
                        ['Awin Deals', stats.server.configFlags.awin],
                        ['Owner Allowlist', stats.server.configFlags.ownerAllowlist],
                        ['Owner Secret', stats.server.configFlags.ownerSecret],
                      ] as const
                    ).map(([label, ok]) => (
                      <div key={label} className="flex items-center justify-between rounded-xl bg-sunk/70 px-2.5 py-1.5">
                        <span className="text-ink-2">{label}</span>
                        <span className={cx('font-bold', ok ? 'text-sage' : 'text-ink-3')}>
                          {ok ? 'On' : 'Off'}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}
          </>
        )}

        {loading && !stats && (
          <p className="py-8 text-center text-[13.5px] text-ink-3">Loading owner stats…</p>
        )}
      </div>
    </Sheet>
  );
};
