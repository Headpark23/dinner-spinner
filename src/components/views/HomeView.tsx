import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, TreePine, Vote } from 'lucide-react';
import { isChristmasSeason } from '../../utils/christmas';
import { useDinner } from '../../context/DinnerContext';
import { CupboardSheet } from '../CupboardSheet';
import { MealKitDealsCard } from '../DealsStrip';
import { Sheet, cx } from '../ui';
import { HOME_ACTIONS, type HomeAction } from './homeActions';

const PhotoAction: React.FC<{
  action: HomeAction;
  onClick: () => void;
  size: 'hero' | 'wide' | 'tile';
  description?: string;
  badge?: string;
  className?: string;
}> = ({ action, onClick, size, description = action.description, badge, className }) => {
  const Icon = action.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${action.title}. ${description}`}
      className={cx(
        'group relative isolate w-full overflow-hidden border border-white/15 text-left text-white shadow-[0_9px_20px_-13px_rgba(25,18,12,0.8),inset_0_1px_0_rgba(255,255,255,0.25),inset_0_-3px_0_rgba(0,0,0,0.22)] outline-none transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(25,18,12,0.85),inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-3px_0_rgba(0,0,0,0.2)] focus-visible:ring-3 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-0 active:scale-[0.985] active:shadow-[0_3px_8px_-5px_rgba(25,18,12,0.8),inset_0_2px_4px_rgba(0,0,0,0.25)]',
        size === 'hero'
          ? 'flex min-h-[96px] items-center gap-3 rounded-[24px] py-3.5 pl-4 pr-3.5'
          : size === 'wide'
            ? 'flex min-h-[64px] items-center gap-3 rounded-[20px] px-3.5 py-2.5'
            : 'flex h-full min-h-[86px] flex-col justify-between gap-1.5 rounded-[20px] p-3 tall:p-3.5',
        className
      )}
    >
      <img
        src={action.photo}
        alt=""
        decoding="async"
        className={cx('absolute inset-0 -z-20 h-full w-full scale-[1.02] object-cover transition-transform duration-500 group-hover:scale-[1.06]', action.imagePosition)}
      />
      <span className={cx('absolute inset-0 -z-10 bg-gradient-to-r', action.wash)} aria-hidden="true" />
      <span className="absolute inset-0 -z-10 bg-[linear-gradient(105deg,rgba(0,0,0,.35)_0%,rgba(0,0,0,.08)_58%,rgba(0,0,0,.02)_100%)]" aria-hidden="true" />

      {size === 'hero' ? (
        <>
          <span className="relative min-w-0 flex-1">
            {badge && <span className="mb-1 inline-flex rounded-full bg-white/16 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.07em] ring-1 ring-white/20 backdrop-blur-sm">{badge}</span>}
            <span className="block font-display text-[23px] font-semibold leading-tight drop-shadow-sm tall:text-[27px]">{action.title}</span>
            <span className="mt-0.5 block text-[13px] leading-snug tall:mt-1 tall:text-[14px] text-white/84 line-clamp-2">{description}</span>
          </span>
          <span className={cx('relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ring-1 tall:h-20 tall:w-20 tall:rounded-[20px] shadow-sm backdrop-blur-[2px] transition-transform duration-200 group-hover:rotate-[-4deg]', action.iconPlate)}>
            <Icon className="h-12 w-12 tall:h-15 tall:w-15" aria-hidden />
          </span>
        </>
      ) : size === 'wide' ? (
        <>
          <span className={cx('relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 shadow-sm backdrop-blur-[2px]', action.iconPlate)}>
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="font-display text-[18px] font-semibold leading-tight drop-shadow-sm">{action.title}</span>
              {badge && <span className="inline-flex rounded-full bg-white/16 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.07em] ring-1 ring-white/20 backdrop-blur-sm">{badge}</span>}
            </span>
            <span className="mt-0.5 block truncate text-[12px] leading-snug text-white/84">{description}</span>
          </span>
          <ArrowRight className="relative h-5 w-5 shrink-0 text-white/80 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </>
      ) : (
        <>
          <span className="relative flex items-center gap-2">
            <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ring-1 shadow-sm backdrop-blur-[2px]', action.iconPlate)}>
              <Icon className="h-4.5 w-4.5" aria-hidden />
            </span>
            <span className="min-w-0 font-display text-[16px] font-semibold leading-tight drop-shadow-sm tall:text-[17px]">{action.title}</span>
          </span>
          <span className="relative block truncate text-[11.5px] leading-snug text-white/84 tall:line-clamp-2 tall:whitespace-normal tall:text-[12px]">{description}</span>
        </>
      )}
    </button>
  );
};

export const HomeView: React.FC<{ onOpenChristmas?: () => void }> = ({ onOpenChristmas }) => {
  const { setActiveView, agreedMeal, proposedMeal, shoppingList, pantry } = useDinner();
  const [chefOpen, setChefOpen] = useState(false);
  const [boxesOpen, setBoxesOpen] = useState(false);

  const spin = HOME_ACTIONS[0];
  const vote = HOME_ACTIONS[1];
  const tiles = HOME_ACTIONS.slice(2);
  const toBuy = shoppingList.filter((item) => !item.checked).length;
  const useNext = pantry.filter((item) => item.freshness === 'red').length;

  const open = (action: HomeAction) => {
    if (action.destination === 'ai-chef') setChefOpen(true);
    else if (action.destination === 'recipe-boxes') setBoxesOpen(true);
    else setActiveView(action.destination);
  };

  const spinDescription = agreedMeal
    ? `Tonight is sorted: ${agreedMeal.title}`
    : proposedMeal
      ? `${proposedMeal.title} is waiting for the vote`
      : spin.description;
  const voteDescription = agreedMeal
    ? `Agreed: ${agreedMeal.title}`
    : proposedMeal
      ? `Vote now on ${proposedMeal.title}`
      : vote.description;

  // Fill the screen below the header (61px) and main padding (52px, less the -4px pull-up),
  // capped so desktop doesn't stretch. Spare height goes to the spin card and the tiles.
  return (
    <div className="-mt-1 flex min-h-[min(calc(100dvh-109px),880px)] flex-col gap-2.5">
      <section className="px-1" aria-labelledby="home-heading">
        <p className="eyebrow text-tomato">Dinner, without the debate</p>
        <h1 id="home-heading" className="mt-1 font-display text-[26px] font-semibold leading-[1.05] tracking-[-0.025em] text-ink text-balance">
          Make dinner easier.
        </h1>
        <p className="mt-1 text-[13.5px] leading-snug text-ink-2">Spin, vote, cook and shop, all in one place.</p>
      </section>

      {onOpenChristmas && isChristmasSeason() && (
        <button
          type="button"
          onClick={onOpenChristmas}
          className="flex w-full items-center gap-2.5 rounded-2xl border border-tomato/25 bg-tomato-soft/70 px-3 py-2 text-left transition-colors hover:border-tomato/45"
        >
          <TreePine className="h-5 w-5 shrink-0 text-tomato" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">
            <span className="font-semibold">Plan Christmas dinner</span>
            <span className="text-ink-2"> · every step timed</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-tomato" aria-hidden="true" />
        </button>
      )}

      <PhotoAction
        action={spin}
        onClick={() => open(spin)}
        size="hero"
        className="flex-[1_1_auto] max-h-[190px]"
        description={spinDescription}
        badge={agreedMeal ? 'Dinner agreed' : proposedMeal ? 'Vote open' : 'Kitchen open'}
      />

      <PhotoAction
        action={vote}
        onClick={() => open(vote)}
        size="wide"
        description={voteDescription}
        badge={proposedMeal && !agreedMeal ? 'Needs your vote' : undefined}
      />

      <div className="grid flex-[3_1_auto] grid-cols-2 grid-rows-[repeat(3,minmax(min-content,1fr))] gap-2.5" aria-label="Dinner tools">
        {tiles.map((action) => {
          const description =
            action.key === 'shopping' && toBuy > 0
              ? `${toBuy} ${toBuy === 1 ? 'item' : 'items'} still to buy`
              : action.key === 'pantry' && useNext > 0
                ? `${useNext} ${useNext === 1 ? 'item needs' : 'items need'} using next`
                : action.description;
          return <PhotoAction key={action.key} action={action} onClick={() => open(action)} size="tile" description={description} />;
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
