import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgePoundSterling,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBasket,
  Sparkles,
  Thermometer,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useDinner } from '../../context/DinnerContext';
import { getOccasionPack, OCCASION_LIST } from '../../data/occasions';
import type { OccasionChefCategory } from '../../types/occasion';
import {
  buildOccasionShoppingList,
  buildOccasionTimeline,
  estimateCashbackStackGbp,
  formatDurationMins,
  toShoppingInputs,
} from '../../utils/occasionEngine';
import { notificationsSupported, showStepNotification, stepDelays } from '../../utils/stepAlerts';
import {
  formatGBP,
  matchOffersToList,
  type CashbackOffer,
} from '../../utils/matchOffersToList.js';
import { getPlatformConfig, getPlatformLinkProps } from '../../config/affiliateConfig.js';
import { CashbackItemBadge, CashbackOfferSheet } from '../CashbackRadar';
import { Card, cx } from '../ui';

type OccasionTab = 'timings' | 'chefs' | 'shopping' | 'cashback';

interface StoredOccasionState {
  centrepieceId: string;
  guests: number;
  serveTime: string;
  donePrepIds: string[];
  doneStepIds: string[];
}

const CHEF_CATEGORY_LABELS: { id: 'all' | OccasionChefCategory; label: string }[] = [
  { id: 'all', label: 'All 20' },
  { id: 'centrepiece', label: 'Centrepiece' },
  { id: 'roasties', label: 'Roasties' },
  { id: 'sides', label: 'Veg & Sides' },
  { id: 'gravy', label: 'Gravy' },
  { id: 'prep', label: 'Prep Ahead' },
  { id: 'leftovers', label: 'Leftovers' },
];

function storageKey(occasionId: string): string {
  return `ds_occasion_${occasionId}_v1`;
}

function loadOccasionState(
  occasionId: string,
  fallback: StoredOccasionState
): StoredOccasionState {
  try {
    const raw = localStorage.getItem(storageKey(occasionId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredOccasionState>;
    return {
      centrepieceId:
        typeof parsed.centrepieceId === 'string' ? parsed.centrepieceId : fallback.centrepieceId,
      guests: typeof parsed.guests === 'number' ? parsed.guests : fallback.guests,
      serveTime: typeof parsed.serveTime === 'string' ? parsed.serveTime : fallback.serveTime,
      donePrepIds: Array.isArray(parsed.donePrepIds)
        ? parsed.donePrepIds.filter((x): x is string => typeof x === 'string')
        : [],
      doneStepIds: Array.isArray(parsed.doneStepIds)
        ? parsed.doneStepIds.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return fallback;
  }
}

const ACTIVE_OCCASION_KEY = 'ds_active_occasion_id_v1';

export const OccasionView: React.FC<{ occasionId?: string }> = ({ occasionId }) => {
  const [selectedOccasionId, setSelectedOccasionId] = useState<string>(() => {
    if (occasionId) return occasionId;
    try {
      const saved = localStorage.getItem(ACTIVE_OCCASION_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return 'christmas';
  });

  const pack = useMemo(() => getOccasionPack(selectedOccasionId), [selectedOccasionId]);
  const { addShoppingItems, setActiveView } = useDinner();

  const [state, setState] = useState<StoredOccasionState>(() =>
    loadOccasionState(pack.id, {
      centrepieceId: pack.centrepieces[0].id,
      guests: pack.defaultGuests,
      serveTime: pack.defaultServeTime,
      donePrepIds: [],
      doneStepIds: [],
    })
  );

  const selectOccasion = (id: string) => {
    const nextPack = getOccasionPack(id);
    setSelectedOccasionId(nextPack.id);
    try {
      localStorage.setItem(ACTIVE_OCCASION_KEY, nextPack.id);
    } catch {
      // ignore
    }
    setState(
      loadOccasionState(nextPack.id, {
        centrepieceId: nextPack.centrepieces[0].id,
        guests: nextPack.defaultGuests,
        serveTime: nextPack.defaultServeTime,
        donePrepIds: [],
        doneStepIds: [],
      })
    );
    setAddedAllBanner(false);
    setAddedItemIds({});
    setChefCategory('all');
    setChefQuery('');
    setAlertNotice(null);
  };

  const [activeTab, setActiveTab] = useState<OccasionTab>('timings');
  const [prepExpanded, setPrepExpanded] = useState(true);
  const [chefCategory, setChefCategory] = useState<'all' | OccasionChefCategory>('all');
  const [chefQuery, setChefQuery] = useState('');
  const [addedAllBanner, setAddedAllBanner] = useState(false);
  const [addedItemIds, setAddedItemIds] = useState<Record<string, boolean>>({});
  const [alertsOn, setAlertsOn] = useState(false);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  // Live UK cashback matching against the generated occasion shopping list
  const [liveCashbackOffers, setLiveCashbackOffers] = useState<CashbackOffer[]>([]);
  const [activeCashbackSheet, setActiveCashbackSheet] = useState<{
    itemName: string;
    offers: CashbackOffer[];
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(pack.id), JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [pack.id, state]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/cashback/offers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.offers)) {
          setLiveCashbackOffers(data.offers);
        }
      })
      .catch(() => {
        // Offline or upstream unavailable: keep empty array
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const donePrepSet = useMemo(() => new Set(state.donePrepIds), [state.donePrepIds]);
  const doneStepSet = useMemo(() => new Set(state.doneStepIds), [state.doneStepIds]);

  const { timing, steps } = useMemo(
    () =>
      buildOccasionTimeline(
        pack,
        state.centrepieceId,
        state.guests,
        state.serveTime,
        doneStepSet
      ),
    [pack, state.centrepieceId, state.guests, state.serveTime, doneStepSet]
  );

  const shopping = useMemo(
    () => buildOccasionShoppingList(pack, state.centrepieceId, state.guests),
    [pack, state.centrepieceId, state.guests]
  );

  // Match live UK cashback offers to the generated occasion items
  const liveCashbackSummary = useMemo(() => {
    const pseudoList = shopping.items.map((item) => ({
      id: item.id,
      name: item.name,
      checked: false,
    }));
    return matchOffersToList(pseudoList, liveCashbackOffers);
  }, [shopping.items, liveCashbackOffers]);

  const estCashbackStackGbp = useMemo(
    () => estimateCashbackStackGbp(pack, shopping.estimatedTotalGbp),
    [pack, shopping.estimatedTotalGbp]
  );

  // Wire browser/PWA step notifications when user toggles alerts on
  useEffect(() => {
    if (!alertsOn) return;
    const delays = stepDelays(
      steps.map((s) => ({ id: s.id, timeString: s.timeString, done: s.done }))
    );
    const timers = delays.map(({ id, ms }) => {
      const step = steps.find((s) => s.id === id);
      return window.setTimeout(() => {
        if (step) {
          void showStepNotification(
            `${pack.title} · ${step.timeString}`,
            step.title,
            `occasion-${pack.id}-${step.id}`
          );
        }
      }, ms);
    });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [alertsOn, steps, pack.id, pack.title]);

  const toggleAlerts = async () => {
    if (alertsOn) {
      setAlertsOn(false);
      setAlertNotice(null);
      return;
    }
    if (!notificationsSupported()) {
      setAlertNotice('This browser does not support step notifications.');
      return;
    }
    if (Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setAlertNotice('Enable notifications in browser settings to get step alerts.');
        return;
      }
    } else if (Notification.permission !== 'granted') {
      setAlertNotice('Notifications are blocked — allow them in browser settings.');
      return;
    }
    setAlertsOn(true);
    setAlertNotice('Step alerts armed for upcoming steps today.');
  };

  const togglePrep = (id: string) => {
    setState((prev) => ({
      ...prev,
      donePrepIds: prev.donePrepIds.includes(id)
        ? prev.donePrepIds.filter((x) => x !== id)
        : [...prev.donePrepIds, id],
    }));
  };

  const toggleStep = (id: string) => {
    setState((prev) => ({
      ...prev,
      doneStepIds: prev.doneStepIds.includes(id)
        ? prev.doneStepIds.filter((x) => x !== id)
        : [...prev.doneStepIds, id],
    }));
  };

  const resetProgress = () => {
    setState((prev) => ({ ...prev, donePrepIds: [], doneStepIds: [] }));
  };

  const filteredTips = useMemo(() => {
    const q = chefQuery.trim().toLowerCase();
    return pack.chefTips.filter((tip) => {
      if (chefCategory !== 'all' && tip.category !== chefCategory) return false;
      if (!q) return true;
      return (
        tip.chef.toLowerCase().includes(q) ||
        tip.headline.toLowerCase().includes(q) ||
        tip.tip.toLowerCase().includes(q) ||
        tip.knownFor.toLowerCase().includes(q)
      );
    });
  }, [pack.chefTips, chefCategory, chefQuery]);

  const totalPrepTasks = useMemo(
    () => pack.prepAheadPhases.reduce((sum, p) => sum + p.tasks.length, 0),
    [pack.prepAheadPhases]
  );

  const handleAddAllToShopping = () => {
    addShoppingItems(toShoppingInputs(shopping.items), pack.title);
    setAddedAllBanner(true);
    const allMap: Record<string, boolean> = {};
    shopping.items.forEach((i) => {
      allMap[i.id] = true;
    });
    setAddedItemIds(allMap);
  };

  const handleAddSingleItem = (id: string) => {
    const found = shopping.items.find((i) => i.id === id);
    if (!found) return;
    addShoppingItems(toShoppingInputs([found]), pack.title);
    setAddedItemIds((prev) => ({ ...prev, [id]: true }));
  };

  const tabs: { id: OccasionTab; label: string; badge?: string }[] = [
    { id: 'timings', label: 'Timings', badge: `${steps.filter((s) => s.done).length}/${steps.length}` },
    { id: 'chefs', label: `${pack.chefTips.length} Chefs` },
    { id: 'shopping', label: 'Shopping', badge: `${shopping.items.length}` },
    {
      id: 'cashback',
      label: 'Cashback',
      badge:
        liveCashbackSummary.totalPotentialSavings > 0
          ? formatGBP(liveCashbackSummary.totalPotentialSavings)
          : `£${Math.round(estCashbackStackGbp)}+`,
    },
  ];

  return (
    <div className="space-y-4 pb-8">
      {/* Occasions Hub Switcher */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <p className="eyebrow">Occasions ({OCCASION_LIST.length})</p>
          <span className="text-[11.5px] font-medium text-ink-3">Switch event anytime</span>
        </div>
        <div
          role="navigation"
          aria-label="Choose an occasion"
          className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {OCCASION_LIST.map((occ) => {
            const active = occ.id === pack.id;
            return (
              <button
                key={occ.id}
                type="button"
                onClick={() => selectOccasion(occ.id)}
                className={cx(
                  'shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-all',
                  active
                    ? 'border-ink bg-ink text-white shadow-xs'
                    : 'border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'
                )}
              >
                {occ.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editorial Hero + Controls */}
      <Card className="overflow-hidden border-line-strong">
        <div className="relative h-44 w-full overflow-hidden bg-[#1b3a2c] sm:h-52">
          <img
            src={pack.heroPhoto}
            alt=""
            className="h-full w-full object-cover saturate-[1.08] contrast-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-tomato px-2.5 py-0.5 text-[11px] font-bold tracking-[0.02em] text-white shadow-xs">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {pack.badge}
            </span>
            <h1 className="mt-1.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[30px]">
              {pack.title}
            </h1>
            <p className="mt-0.5 max-w-xl text-[13px] leading-snug text-white/85">
              {pack.subtitle}
            </p>
          </div>
        </div>

        {/* Interactive Config Bar */}
        <div className="space-y-3.5 p-4">
          {/* Centrepiece selector */}
          <div>
            <p className="eyebrow mb-2">1. Choose your centrepiece</p>
            <div className="flex flex-wrap gap-1.5">
              {pack.centrepieces.map((c) => {
                const selected = c.id === timing.centrepiece.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, centrepieceId: c.id }))}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-all',
                      selected
                        ? 'border-tomato bg-tomato text-white shadow-xs'
                        : 'border-line bg-sunk/70 text-ink hover:border-line-strong hover:bg-sunk'
                    )}
                  >
                    <span>{c.shortName}</span>
                    {c.dietTag !== 'meat' && (
                      <span
                        className={cx(
                          'rounded-full px-1.5 py-0.2 text-[10px] font-bold uppercase',
                          selected ? 'bg-white/20 text-white' : 'bg-sage-soft text-sage'
                        )}
                      >
                        {c.dietTag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Guests + Serving Time */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl border border-line bg-sunk/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-tomato" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-3">
                    Guests
                  </p>
                  <p className="text-[15px] font-bold text-ink tabular-nums">
                    {state.guests} people
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Fewer guests"
                  disabled={state.guests <= pack.minGuests}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      guests: Math.max(pack.minGuests, prev.guests - 1),
                    }))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink transition hover:border-line-strong disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="More guests"
                  disabled={state.guests >= pack.maxGuests}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      guests: Math.min(pack.maxGuests, prev.guests + 1),
                    }))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink transition hover:border-line-strong disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-line bg-sunk/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-tomato" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-3">
                    Serve dinner at
                  </p>
                  <p className="text-[15px] font-bold text-ink tabular-nums">{state.serveTime}</p>
                </div>
              </div>
              <select
                aria-label="Target serving time"
                value={state.serveTime}
                onChange={(e) => setState((prev) => ({ ...prev, serveTime: e.target.value }))}
                className="h-9 rounded-xl border border-line bg-card px-2.5 text-[14px] font-semibold text-ink outline-none focus:border-tomato"
              >
                {pack.serveTimeOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Calculated Summary Strip */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line/80 bg-paper/70 p-3 sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-3">
                Size
              </p>
              <p className="text-[15px] font-bold text-ink tabular-nums">{timing.weightKg}kg</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-3">
                Oven cook
              </p>
              <p className="text-[15px] font-bold text-ink tabular-nums">
                {formatDurationMins(timing.cookMins)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-3">
                Rest window
              </p>
              <p className="text-[15px] font-bold text-sage tabular-nums">
                {formatDurationMins(timing.restMins)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-3">
                Est. shop
              </p>
              <p className="text-[15px] font-bold text-ink tabular-nums">
                {formatGBP(shopping.estimatedTotalGbp)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Christmas Dinner planner sections"
        className="grid grid-cols-4 gap-1.5 rounded-2xl border border-line bg-card p-1.5 shadow-[var(--shadow-card)]"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cx(
                'flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[12.5px] font-semibold transition-all sm:flex-row sm:gap-1.5 sm:text-[13.5px]',
                active
                  ? 'bg-tomato text-white shadow-xs'
                  : 'text-ink-2 hover:bg-sunk hover:text-ink'
              )}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={cx(
                    'rounded-full px-1.5 py-0.2 text-[10.5px] font-bold tabular-nums',
                    active ? 'bg-white/20 text-white' : 'bg-sunk text-ink-2'
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TIMINGS */}
      {activeTab === 'timings' && (
        <div className="space-y-4">
          {/* Prep-Ahead Collapsible Card */}
          <Card className="overflow-hidden">
            <button
              type="button"
              onClick={() => setPrepExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-3 p-4 text-left"
            >
              <div>
                <p className="eyebrow text-sage">Get ahead · stress-free day</p>
                <h2 className="mt-0.5 font-display text-[19px] font-semibold text-ink">
                  Prep-ahead checklist ({state.donePrepIds.length}/{totalPrepTasks})
                </h2>
              </div>
              {prepExpanded ? (
                <ChevronUp className="h-5 w-5 text-ink-3" />
              ) : (
                <ChevronDown className="h-5 w-5 text-ink-3" />
              )}
            </button>

            {prepExpanded && (
              <div className="space-y-4 border-t border-line px-4 pb-4 pt-3">
                {pack.prepAheadPhases.map((phase) => (
                  <div key={phase.id} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[14px] font-bold text-ink">{phase.windowLabel}</h3>
                      <span className="text-[12px] text-ink-3">{phase.subtitle}</span>
                    </div>
                    <ul className="space-y-1.5">
                      {phase.tasks.map((task) => {
                        const checked = donePrepSet.has(task.id);
                        return (
                          <li key={task.id}>
                            <button
                              type="button"
                              onClick={() => togglePrep(task.id)}
                              className={cx(
                                'flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition',
                                checked
                                  ? 'border-sage/30 bg-sage-soft/50'
                                  : 'border-line bg-paper/60 hover:border-line-strong'
                              )}
                            >
                              <span
                                className={cx(
                                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                                  checked
                                    ? 'border-sage bg-sage text-white'
                                    : 'border-line-strong bg-card'
                                )}
                              >
                                {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={cx(
                                      'text-[14px] font-semibold',
                                      checked ? 'text-ink-3 line-through' : 'text-ink'
                                    )}
                                  >
                                    {task.title}
                                  </span>
                                  {task.chefCredit && (
                                    <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-saffron">
                                      {task.chefCredit}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-[12.5px] leading-snug text-ink-2">
                                  {task.detail}
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Christmas Day Backwards Timeline */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow text-tomato">Backwards from {state.serveTime}</p>
                <h2 className="mt-0.5 font-display text-[20px] font-semibold text-ink">
                  {pack.title} schedule
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleAlerts}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12.5px] font-semibold transition',
                    alertsOn
                      ? 'border-sage bg-sage text-white'
                      : 'border-line bg-sunk text-ink hover:border-line-strong'
                  )}
                >
                  {alertsOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                  {alertsOn ? 'Alerts on' : 'Step alerts'}
                </button>
                {(state.doneStepIds.length > 0 || state.donePrepIds.length > 0) && (
                  <button
                    type="button"
                    onClick={resetProgress}
                    title="Reset checkmarks"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-card text-ink-2 hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {alertNotice && (
              <p className="mt-2 rounded-xl bg-sunk px-3 py-2 text-[12.5px] font-medium text-ink-2">
                {alertNotice}
              </p>
            )}

            {/* Probe & Resting Tip Box */}
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-saffron/30 bg-saffron-soft/60 p-3">
              <Thermometer className="mt-0.5 h-4 w-4 shrink-0 text-saffron" aria-hidden="true" />
              <div className="text-[12.5px] leading-snug text-ink">
                <span className="font-bold">Probe target: {timing.centrepiece.probeTargetC}.</span>{' '}
                {timing.centrepiece.carvingNote}
              </div>
            </div>

            <ol className="mt-4 space-y-2.5">
              {steps.map((step) => (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    className={cx(
                      'flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition',
                      step.done
                        ? 'border-sage/30 bg-sage-soft/45'
                        : 'border-line bg-paper/50 hover:border-line-strong'
                    )}
                  >
                    <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                      <span
                        className={cx(
                          'rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums',
                          step.done ? 'bg-sage text-white' : 'bg-tomato-soft text-tomato'
                        )}
                      >
                        {step.timeString}
                      </span>
                      {step.ovenTempC && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-ink-3 tabular-nums">
                          <Flame className="h-3 w-3 text-tomato" />
                          {step.ovenTempC}°C
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cx(
                            'text-[14.5px] font-semibold leading-snug',
                            step.done ? 'text-ink-3 line-through' : 'text-ink'
                          )}
                        >
                          {step.title}
                        </span>
                        {step.chefCredit && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sunk px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                            <ChefHat className="h-3 w-3 text-tomato" />
                            {step.chefCredit}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] leading-snug text-ink-2">{step.detail}</p>
                    </div>
                    <span
                      className={cx(
                        'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                        step.done
                          ? 'border-sage bg-sage text-white'
                          : 'border-line-strong bg-card'
                      )}
                    >
                      {step.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}

      {/* TAB 2: TOP 20 CHEFS */}
      {activeTab === 'chefs' && (
        <div className="space-y-3">
          <Card className="space-y-3 p-4">
            <div>
              <p className="eyebrow text-tomato">Researched culinary playbook</p>
              <h2 className="mt-0.5 font-display text-[20px] font-semibold text-ink">
                Top {pack.chefTips.length} chef tips for {pack.title}
              </h2>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={chefQuery}
                onChange={(e) => setChefQuery(e.target.value)}
                placeholder="Search chef or dish (e.g. Ramsay, roasties, sprouts, gravy)…"
                className="w-full rounded-xl border border-line bg-paper py-2.5 pl-9 pr-3 text-[14px] text-ink outline-none placeholder:text-ink-3 focus:border-tomato"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CHEF_CATEGORY_LABELS.map((cat) => {
                const active = chefCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setChefCategory(cat.id)}
                    className={cx(
                      'rounded-full border px-3 py-1 text-[12.5px] font-semibold transition',
                      active
                        ? 'border-tomato bg-tomato text-white'
                        : 'border-line bg-sunk/70 text-ink-2 hover:text-ink'
                    )}
                  >
                    {cat.id === 'all' ? `All (${pack.chefTips.length})` : cat.label}
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredTips.map((tip, idx) => (
              <Card key={tip.id} className="flex flex-col justify-between gap-2.5 p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-[17px] font-semibold leading-tight text-ink">
                        {tip.chef}
                      </h3>
                      <p className="text-[12px] font-medium text-ink-3">{tip.knownFor}</p>
                    </div>
                    <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-bold text-ink-2 tabular-nums">
                      #{idx + 1}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[14px] font-bold leading-snug text-tomato">
                    {tip.headline}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{tip.tip}</p>
                </div>
                <div className="flex items-center justify-between border-t border-line/70 pt-2">
                  <span className="rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-semibold capitalize text-ink-2">
                    {tip.category}
                  </span>
                  {tip.appliesToStepId && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('timings')}
                      className="text-[12px] font-semibold text-sage hover:underline"
                    >
                      In timeline →
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {filteredTips.length === 0 && (
            <Card className="p-6 text-center text-[14px] text-ink-2">
              No chef tips matched “{chefQuery}”. Try searching for turkey, roasties, gravy, or sprouts.
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: SHOPPING LIST */}
      {activeTab === 'shopping' && (
        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-saffron">
                  Scaled for {state.guests} guests · {timing.centrepiece.shortName}
                </p>
                <h2 className="mt-0.5 font-display text-[20px] font-semibold text-ink">
                  {pack.title} shopping list ({shopping.items.length} items)
                </h2>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  Est. UK supermarket total:{' '}
                  <span className="font-bold text-ink tabular-nums">
                    {formatGBP(shopping.estimatedTotalGbp)}
                  </span>{' '}
                  · ~{formatGBP(shopping.estimatedTotalGbp / state.guests)} per head
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAllToShopping}
                className="inline-flex items-center gap-1.5 rounded-xl bg-tomato px-4 py-2.5 text-[13.5px] font-bold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
              >
                <ShoppingBasket className="h-4 w-4" />
                Add all to Shopping List
              </button>
            </div>

            {addedAllBanner && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage/30 bg-sage-soft px-3.5 py-2.5 text-[13px] text-sage">
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Added {shopping.items.length} items to your Dinner Spinner Shopping List!
                </span>
                <button
                  type="button"
                  onClick={() => setActiveView(6)}
                  className="font-bold underline"
                >
                  Open Shopping List
                </button>
              </div>
            )}

            {liveCashbackSummary.matchedItems.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sage/30 bg-sage-soft/70 px-3.5 py-2.5 text-[13px] text-sage">
                <span className="font-semibold">
                  {liveCashbackSummary.totalPotentialSavings > 0
                    ? `${formatGBP(liveCashbackSummary.totalPotentialSavings)} in live cashback matched on this list`
                    : `${liveCashbackSummary.matchedItems.length} live cashback offers matched`}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('cashback')}
                  className="font-bold underline"
                >
                  View cashback
                </button>
              </div>
            )}
          </Card>

          {shopping.byAisle.map((group) => (
            <Card key={group.aisle} className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line bg-sunk/50 px-4 py-2.5">
                <h3 className="text-[13.5px] font-bold uppercase tracking-[0.04em] text-ink-2">
                  {group.aisle}
                </h3>
                <span className="text-[12px] font-semibold text-ink-3 tabular-nums">
                  {group.items.length} items
                </span>
              </div>
              <ul className="divide-y divide-line">
                {group.items.map((item) => {
                  const matched = liveCashbackSummary.matchesByItemId[item.id];
                  const added = Boolean(addedItemIds[item.id]);
                  return (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[14.5px] font-semibold text-ink">
                            {item.name}
                          </span>
                          <span className="rounded-full bg-sunk px-2 py-0.5 text-[11.5px] font-bold text-ink-2 tabular-nums">
                            {item.quantityLabel}
                          </span>
                          {matched && matched.length > 0 && (
                            <CashbackItemBadge
                              offer={matched[0]}
                              extraCount={matched.length - 1}
                              onClick={() =>
                                setActiveCashbackSheet({
                                  itemName: item.name,
                                  offers: matched,
                                })
                              }
                            />
                          )}
                        </div>
                        {item.note && (
                          <p className="mt-0.5 text-[12px] text-ink-3">{item.note}</p>
                        )}
                        {item.cashbackHint && !matched && (
                          <p className="mt-0.5 text-[12px] font-medium text-sage">
                            Tip: {item.cashbackHint}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[13px] font-semibold text-ink-2 tabular-nums">
                          {formatGBP(item.estimatedGbp)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddSingleItem(item.id)}
                          aria-label={`Add ${item.name} to shopping list`}
                          className={cx(
                            'inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-semibold transition',
                            added
                              ? 'border-sage/40 bg-sage-soft text-sage'
                              : 'border-line bg-card text-ink hover:border-line-strong'
                          )}
                        >
                          {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          {added ? 'Added' : 'Add'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {/* TAB 4: CASHBACK */}
      {activeTab === 'cashback' && (
        <div className="space-y-4">
          <Card className="border-sage/35 bg-sage-soft/50 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sage text-white shadow-xs">
                <BadgePoundSterling className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-sage">UK {pack.title} Cashback Stack</p>
                <h2 className="mt-0.5 font-display text-[22px] font-semibold leading-tight text-ink tabular-nums">
                  Save ~{formatGBP(estCashbackStackGbp + liveCashbackSummary.totalPotentialSavings)} on your{' '}
                  {formatGBP(shopping.estimatedTotalGbp)} shop
                </h2>
                <p className="mt-1 text-[13px] leading-snug text-ink-2">
                  Stack an instant supermarket gift card before paying, then upload the same receipt
                  across UK grocery cashback apps.
                </p>
              </div>
            </div>
          </Card>

          {/* Live matched offers from /api/cashback/offers */}
          {liveCashbackSummary.matchedItems.length > 0 && (
            <Card className="p-4">
              <p className="eyebrow text-sage">Live offers matched right now</p>
              <ul className="mt-2.5 divide-y divide-line">
                {liveCashbackSummary.matchedItems.map((m) => (
                  <li key={m.item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-ink">{m.item.name}</p>
                      <p className="text-[12px] text-ink-2">
                        {m.bestOffer.productName} · {m.bestOffer.platform}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveCashbackSheet({ itemName: m.item.name, offers: m.offers })
                      }
                      className="shrink-0 rounded-xl bg-sage px-3 py-1.5 text-[12.5px] font-bold text-white"
                    >
                      Claim {m.bestOffer.cashbackAmount > 0 ? formatGBP(m.bestOffer.cashbackAmount) : 'offer'}
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Step-by-step Cashback Stack */}
          <div className="space-y-2.5">
            {pack.cashbackPlays.map((play) => {
              const platform = getPlatformConfig(play.platformId);
              const linkProps = platform ? getPlatformLinkProps(platform) : undefined;
              return (
                <Card key={play.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold text-white shadow-xs"
                        style={{ backgroundColor: platform?.brandColor ?? '#2c593c' }}
                      >
                        {play.stepNumber}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-[15px] font-bold text-ink">{play.title}</h3>
                          <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-bold text-sage">
                            {play.typicalSavingLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] leading-snug text-ink-2">
                          {play.howItWorks}
                        </p>
                        <p className="mt-1 text-[12px] font-medium text-ink-3">
                          Best for: {play.bestFor}
                        </p>
                      </div>
                    </div>
                  </div>
                  {platform && (
                    <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5">
                      <span className="text-[12px] font-semibold text-ink-2">
                        {platform.name} · {platform.signupHighlight}
                      </span>
                      <a
                        {...linkProps}
                        className="inline-flex items-center gap-1 rounded-xl bg-sunk px-3 py-1.5 text-[12.5px] font-bold text-ink transition hover:bg-tomato hover:text-white"
                      >
                        {platform.ctaText}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          <p className="px-1 text-[11.5px] leading-snug text-ink-3">
            Partner links: Dinner Spinner may earn a commission if you sign up or claim via these
            links, at no cost to you. Cashback rates vary by retailer and date.
          </p>
        </div>
      )}

      {/* All Occasions Quick Grid */}
      <Card className="space-y-2.5 p-4">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-4 w-4 text-tomato" />
          <p className="text-[13.5px] font-bold text-ink">Plan another occasion</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {OCCASION_LIST.filter((o) => o.id !== pack.id).map((occ) => (
            <button
              key={occ.id}
              type="button"
              onClick={() => {
                selectOccasion(occ.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="rounded-xl border border-line bg-paper/70 px-3 py-2 text-left transition hover:border-line-strong hover:bg-sunk"
            >
              <p className="truncate text-[13px] font-semibold text-ink">{occ.title}</p>
              <p className="text-[11px] text-ink-3">{occ.badge}</p>
            </button>
          ))}
        </div>
      </Card>

      <CashbackOfferSheet
        isOpen={Boolean(activeCashbackSheet)}
        onClose={() => setActiveCashbackSheet(null)}
        itemName={activeCashbackSheet?.itemName ?? ''}
        offers={activeCashbackSheet?.offers ?? []}
      />
    </div>
  );
};
