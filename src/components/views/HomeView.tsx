import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, Receipt, ShoppingBasket, Sparkles } from 'lucide-react';
import { useDinner } from '../../context/DinnerContext';
import { resolveMealPhoto } from '../../data/photos';
import { CupboardSheet } from '../CupboardSheet';
import { MealKitDealsCard } from '../DealsStrip';
import { Sheet, cx } from '../ui';
import { HOME_ACTIONS, type HomeAction } from './homeActions';

function getTonightEyebrow(): string {
  try {
    const now = new Date();
    const day = now.toLocaleDateString('en-GB', { weekday: 'long' });
    const hour = now.getHours();
    if (hour < 12) return `${day} kitchen`;
    if (hour < 17) return `${day} dinner`;
    return `${day} night`;
  } catch {
    return 'Tonight’s dinner';
  }
}

/**
 * Crisp Split Photo Card for the 6 lower kitchen tools:
 * - Top: vibrant, un-washed, high-contrast food photography (zero muddy tint)
 * - Bottom: clean warm-editorial card body with crisp title & live status
 */
const SplitPhotoTile: React.FC<{
  action: HomeAction;
  onClick: () => void;
  description?: string;
  pill?: { label: string; tone: 'tomato' | 'sage' | 'saffron' };
}> = ({ action, onClick, description = action.description, pill }) => {
  const Icon = action.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${action.title}. ${description}`}
      className="group flex h-full w-full flex-col overflow-hidden rounded-[22px] border border-line bg-card text-left shadow-[var(--shadow-card)] outline-none transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-elevated)] focus-visible:ring-3 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-0 active:scale-[0.985]"
    >
      {/* Un-washed, bright food photography */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-sunk">
        <img
          src={action.photo}
          alt=""
          decoding="async"
          className={cx(
            'h-full w-full object-cover saturate-[1.12] contrast-[1.04] transition-transform duration-500 ease-out group-hover:scale-[1.06]',
            action.imagePosition || 'object-center'
          )}
        />
        {/* Crisp top-left floating icon chip */}
        <span
          className={cx(
            'absolute top-2.5 left-2.5 flex h-8 w-8 items-center justify-center rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.22)] ring-1 backdrop-blur-md transition-transform duration-200 group-hover:scale-105',
            action.iconPlate
          )}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </span>

        {/* Optional live status badge */}
        {pill && (
          <span
            className={cx(
              'absolute top-2.5 right-2.5 inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold tracking-[0.01em] shadow-[0_4px_10px_rgba(0,0,0,0.22)] ring-1 ring-white/25',
              pill.tone === 'tomato' && 'bg-tomato text-white',
              pill.tone === 'sage' && 'bg-sage text-white',
              pill.tone === 'saffron' && 'bg-saffron text-white'
            )}
          >
            {pill.label}
          </span>
        )}
      </div>

      {/* Clean editorial card surface */}
      <div className="flex flex-1 flex-col justify-between gap-1 px-3 py-2.5 tall:px-3.5 tall:py-3">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate font-display text-[16px] font-semibold leading-tight tracking-[-0.015em] text-ink tall:text-[17px]">
            {action.title}
          </span>
          <ArrowRight
            className="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-tomato"
            aria-hidden="true"
          />
        </div>
        <span className="line-clamp-2 text-[12px] leading-snug text-ink-2">
          {description}
        </span>
      </div>
    </button>
  );
};

export const HomeView: React.FC<{
  onOpenChef?: () => void;
  onOpenBoxes?: () => void;
}> = ({ onOpenChef, onOpenBoxes }) => {
  const { setActiveView, agreedMeal, proposedMeal, shoppingList, pantry, freezer, cupboard } = useDinner();
  const [chefOpen, setChefOpen] = useState(false);
  const [boxesOpen, setBoxesOpen] = useState(false);
  const [heroPhotoFailed, setHeroPhotoFailed] = useState(false);

  const spin = HOME_ACTIONS[0];
  const vote = HOME_ACTIONS[1];
  const tiles = HOME_ACTIONS.slice(2);
  const SpinIcon = spin.icon;
  const VoteIcon = vote.icon;

  const toBuy = shoppingList.filter((item) => !item.checked).length;
  const useNext = pantry.filter((item) => item.freshness === 'red').length;
  const stockedCount = pantry.length + cupboard.filter((c) => !c.low).length + freezer.filter((f) => f.portions > 0).length;

  const tonightEyebrow = useMemo(() => getTonightEyebrow(), []);

  const spotlightMeal = agreedMeal || proposedMeal || null;
  const resolvedHero = spotlightMeal ? resolveMealPhoto(spotlightMeal) : null;
  const heroPhoto = !heroPhotoFailed && resolvedHero?.url ? resolvedHero.url : spin.photo;

  const open = (action: HomeAction) => {
    if (action.destination === 'ai-chef') {
      if (onOpenChef) onOpenChef();
      else setChefOpen(true);
    } else if (action.destination === 'recipe-boxes') {
      if (onOpenBoxes) onOpenBoxes();
      else setBoxesOpen(true);
    } else {
      setActiveView(action.destination);
    }
  };

  const spinTitle = agreedMeal ? agreedMeal.title : spin.title;
  const spinDescription = agreedMeal
    ? 'Tonight’s winner is locked in — tap to view or spin again.'
    : proposedMeal
      ? `${proposedMeal.title} is up for the family vote.`
      : spin.description;
  const spinCta = agreedMeal ? 'View or spin again' : proposedMeal ? 'Spin another idea' : 'Spin now';
  const heroBadge = agreedMeal
    ? { label: 'Tonight is sorted', tone: 'sage' as const }
    : proposedMeal
      ? { label: 'Vote open', tone: 'tomato' as const }
      : { label: 'Ready to spin', tone: 'glass' as const };

  const voteDescription = agreedMeal
    ? `Agreed: ${agreedMeal.title}`
    : proposedMeal
      ? `Vote now on ${proposedMeal.title}`
      : vote.description;

  const openReceiptScan = () => {
    try {
      sessionStorage.setItem('ds_pantry_tab', 'camera');
    } catch {
      // ignore
    }
    setActiveView(2);
  };

  return (
    <div className="-mt-1 flex flex-col gap-3.5 pb-4">
      {/* Editorial Masthead + Live Kitchen Hooks */}
      <section className="px-0.5" aria-labelledby="home-heading">
        <p className="eyebrow text-tomato">{tonightEyebrow}</p>
        <h1
          id="home-heading"
          className="mt-0.5 font-display text-[28px] font-semibold leading-[1.06] tracking-[-0.025em] text-ink text-balance"
        >
          {agreedMeal ? 'Dinner is sorted.' : 'What’s for dinner?'}
        </h1>

        <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Kitchen updates">
          <button
            type="button"
            onClick={openReceiptScan}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-sage/35 bg-sage-soft px-3 py-1 text-[12px] font-bold text-sage transition-colors hover:bg-sage/15"
          >
            <Receipt className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Scan receipt · cashback
          </button>
          {proposedMeal && !agreedMeal && (
            <button
              type="button"
              onClick={() => open(vote)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-tomato/25 bg-tomato-soft px-3 py-1 text-[12px] font-semibold text-tomato transition-colors hover:bg-tomato/15"
            >
              <span className="h-2 w-2 rounded-full bg-tomato animate-pulse" aria-hidden="true" />
              Vote open: {proposedMeal.title}
            </button>
          )}
          {useNext > 0 && (
            <button
              type="button"
              onClick={() => setActiveView(2)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-saffron/30 bg-saffron-soft px-3 py-1 text-[12px] font-semibold text-saffron transition-colors hover:opacity-90"
            >
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {useNext} {useNext === 1 ? 'item' : 'items'} to use next
            </button>
          )}
          {toBuy > 0 && (
            <button
              type="button"
              onClick={() => setActiveView(6)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-sage/25 bg-sage-soft px-3 py-1 text-[12px] font-semibold text-sage transition-colors hover:opacity-90"
            >
              <ShoppingBasket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {toBuy} on shopping list
            </button>
          )}
        </div>
      </section>

      {/* TALL FOOD-MAGAZINE HERO CARD */}
      <button
        type="button"
        onClick={() => open(spin)}
        aria-label={`${spinTitle}. ${spinDescription}`}
        className="group relative isolate flex min-h-[244px] w-full flex-col justify-between overflow-hidden rounded-[28px] border border-black/10 bg-enamel p-4 text-left text-white shadow-[0_18px_38px_-16px_rgba(28,22,17,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] outline-none transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_46px_-16px_rgba(28,22,17,0.65)] focus-visible:ring-3 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-0 active:scale-[0.99] tall:min-h-[276px] tall:p-5"
      >
        {/* Crisp, un-washed, mouth-watering full-bleed food photo */}
        <img
          src={heroPhoto}
          alt=""
          decoding="async"
          onError={() => setHeroPhotoFailed(true)}
          className="absolute inset-0 -z-20 h-full w-full scale-[1.01] object-cover object-center saturate-[1.15] contrast-[1.05] transition-transform duration-700 ease-out group-hover:scale-[1.06]"
        />
        {/* Bottom-only cinematic readability scrim — leaves top food photography 100% vivid */}
        <span
          className="absolute inset-0 -z-10 bg-gradient-to-t from-[#120d09]/92 via-[#120d09]/38 via-48% to-black/15"
          aria-hidden="true"
        />

        {/* Top Row: Live Status Pill + Bespoke Fruit Machine Medallion */}
        <div className="relative flex items-start justify-between gap-3">
          <span
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] shadow-sm backdrop-blur-md',
              heroBadge.tone === 'sage' && 'bg-sage/95 text-white ring-1 ring-white/25',
              heroBadge.tone === 'tomato' && 'bg-tomato/95 text-white ring-1 ring-white/25',
              heroBadge.tone === 'glass' && 'bg-black/45 text-white ring-1 ring-white/25'
            )}
          >
            <span
              className={cx(
                'h-1.5 w-1.5 rounded-full',
                heroBadge.tone === 'tomato' ? 'bg-white animate-pulse' : 'bg-brass-bright'
              )}
              aria-hidden="true"
            />
            {heroBadge.label}
          </span>

          <span
            className={cx(
              'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-2 shadow-[0_10px_22px_-8px_rgba(0,0,0,0.65)] transition-transform duration-300 group-hover:rotate-[-5deg] group-hover:scale-105 tall:h-16 tall:w-16',
              spin.iconPlate
            )}
          >
            <SpinIcon className="h-10 w-10 tall:h-12 tall:w-12" aria-hidden />
          </span>
        </div>

        {/* Bottom Row: Bold Magazine Title + Primary Terracotta CTA */}
        <div className="relative mt-auto pt-10">
          <p className="font-display text-[29px] font-semibold leading-[1.04] tracking-[-0.025em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] tall:text-[33px]">
            {spinTitle}
          </p>
          <p className="mt-1.5 max-w-[34ch] text-[13.5px] leading-snug text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]">
            {spinDescription}
          </p>

          <div className="mt-3.5 flex items-center gap-2.5">
            <span className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-b from-[#d14830] to-[#b5321c] px-5 text-[14.5px] font-bold text-white shadow-[0_8px_20px_-6px_rgba(184,55,34,0.75),inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform duration-150 group-hover:brightness-105">
              <span>{spinCta}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </button>

      {/* FEATURED HORIZONTAL EDITORIAL CARD: VOTE TOGETHER */}
      <button
        type="button"
        onClick={() => open(vote)}
        aria-label={`${vote.title}. ${voteDescription}`}
        className="group flex w-full items-center gap-3.5 overflow-hidden rounded-[22px] border border-line bg-card p-2.5 pr-3.5 text-left shadow-[var(--shadow-card)] outline-none transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-elevated)] focus-visible:ring-3 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-0 active:scale-[0.985]"
      >
        <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-[15px] bg-sunk">
          <img
            src={vote.photo}
            alt=""
            decoding="async"
            className="h-full w-full object-cover saturate-[1.12] contrast-[1.04] transition-transform duration-500 group-hover:scale-[1.08]"
          />
          <span
            className="absolute bottom-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-lg bg-tomato text-white shadow-sm"
            aria-hidden="true"
          >
            <VoteIcon className="h-3.5 w-3.5" aria-hidden />
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-[18px] font-semibold leading-tight text-ink">
              {vote.title}
            </span>
            {proposedMeal && !agreedMeal && (
              <span className="inline-flex items-center rounded-full bg-tomato-soft px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.04em] text-tomato">
                Needs your vote
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-[12.5px] leading-snug text-ink-2">
            {voteDescription}
          </p>
        </div>

        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sunk text-ink-2 transition-colors group-hover:bg-tomato group-hover:text-white">
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </button>

      {/* SEASONAL OCCASION SPOTLIGHT: CHRISTMAS DINNER PLANNER */}
      <button
        type="button"
        onClick={() => setActiveView(10)}
        aria-label="Christmas Dinner Planner. Top 20 chefs tips, backwards timings, shopping list and UK cashback."
        className="group flex w-full items-center gap-3.5 overflow-hidden rounded-[22px] border border-sage/35 bg-gradient-to-r from-[#183a2c] via-[#214b39] to-[#2c593c] p-3 pr-3.5 text-left text-white shadow-[var(--shadow-card)] outline-none transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-elevated)] focus-visible:ring-3 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-0 active:scale-[0.985]"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-[#f6d58b] ring-1 ring-white/20 backdrop-blur-xs">
          <Sparkles className="h-6 w-6" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-[18px] font-semibold leading-tight text-white">
              Christmas &amp; Occasions
            </span>
            <span className="inline-flex items-center rounded-full bg-tomato px-2 py-0.5 text-[10.5px] font-bold tracking-[0.02em] text-white">
              9 event planners
            </span>
          </div>
          <p className="mt-0.5 truncate text-[12.5px] leading-snug text-white/85">
            Christmas, Parties, Sunday Roast, BBQ, NYE, Easter &amp; cashback
          </p>
        </div>

        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors group-hover:bg-tomato">
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </button>

      {/* 6 CRISP SPLIT PHOTO CARDS (2-COLUMN EDITORIAL GRID) */}
      <div className="grid grid-cols-2 gap-3" aria-label="Dinner tools">
        {tiles.map((action) => {
          let description = action.description;
          let pill: { label: string; tone: 'tomato' | 'sage' | 'saffron' } | undefined;

          if (action.key === 'shopping' && toBuy > 0) {
            description = `${toBuy} ${toBuy === 1 ? 'item' : 'items'} still to buy`;
            pill = { label: `${toBuy} to buy`, tone: 'saffron' };
          } else if (action.key === 'pantry' && useNext > 0) {
            description = `${useNext} ${useNext === 1 ? 'item needs' : 'items need'} using next`;
            pill = { label: `${useNext} use next`, tone: 'tomato' };
          } else if (action.key === 'pantry' && stockedCount > 0) {
            pill = { label: `${stockedCount} stocked`, tone: 'sage' };
          } else if (action.key === 'ai-chef' && stockedCount > 0) {
            pill = { label: 'From stock', tone: 'tomato' };
          }

          return (
            <SplitPhotoTile
              key={action.key}
              action={action}
              onClick={() => open(action)}
              description={description}
              pill={pill}
            />
          );
        })}
      </div>

      {(agreedMeal || proposedMeal) && (
        <p className="sr-only" role="status">
          {agreedMeal ? `Dinner agreed: ${agreedMeal.title}` : `Vote open for ${proposedMeal?.title}`}
        </p>
      )}

      <CupboardSheet isOpen={chefOpen} onClose={() => setChefOpen(false)} />
      <Sheet
        isOpen={boxesOpen}
        onClose={() => setBoxesOpen(false)}
        title="Recipe boxes"
        subtitle="Compare current UK meal-kit offers without hunting through the app."
        labelledBy="home-recipe-boxes-title"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-2xl border border-sage/25 bg-sage-soft/55 p-3 text-[13px] text-ink-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden="true" />
            <p>Choose a box when you want the planning and ingredients handled for you.</p>
          </div>
          <MealKitDealsCard />
        </div>
      </Sheet>
    </div>
  );
};
