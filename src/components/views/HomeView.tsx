import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Vote } from 'lucide-react';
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
}> = ({ action, onClick, size, description = action.description, badge }) => {
  const Icon = action.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${action.title}. ${description}`}
      className={cx(
        'group relative isolate w-full overflow-hidden border border-white/15 text-left text-white shadow-[0_9px_20px_-13px_rgba(25,18,12,0.8),inset_0_1px_0_rgba(255,255,255,0.25),inset_0_-3px_0_rgba(0,0,0,0.22)] outline-none transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(25,18,12,0.85),inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-3px_0_rgba(0,0,0,0.2)] focus-visible:ring-3 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-0 active:scale-[0.985] active:shadow-[0_3px_8px_-5px_rgba(25,18,12,0.8),inset_0_2px_4px_rgba(0,0,0,0.25)]',
        size === 'hero' ? 'min-h-[142px] rounded-[28px] p-5' : size === 'wide' ? 'min-h-[86px] rounded-[22px] p-4' : 'min-h-[128px] rounded-[22px] p-3.5'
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

      <span className={cx('relative flex h-11 w-11 items-center justify-center rounded-2xl ring-1 shadow-sm backdrop-blur-[2px]', action.iconPlate, size === 'hero' && 'h-14 w-14')}>
        <Icon className={size === 'hero' ? 'h-9 w-9' : 'h-5.5 w-5.5'} aria-hidden />
      </span>

      <span className={cx('relative mt-3 flex items-end justify-between gap-2', size === 'wide' && 'mt-2')}>
        <span className="min-w-0">
          {badge && <span className="mb-1 inline-flex rounded-full bg-white/16 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.07em] ring-1 ring-white/20 backdrop-blur-sm">{badge}</span>}
          <span className={cx('block font-display font-semibold leading-tight text-balance drop-shadow-sm', size === 'hero' ? 'text-[27px]' : size === 'wide' ? 'text-[20px]' : 'text-[18px]')}>
            {action.title}
          </span>
          <span className={cx('mt-1 block max-w-[24rem] leading-snug text-white/84', size === 'hero' ? 'text-[14px]' : 'text-[12px]', size === 'tile' && 'line-clamp-2')}>
            {description}
          </span>
        </span>
        {(size === 'hero' || size === 'wide') && <ArrowRight className="mb-1 h-5 w-5 shrink-0 text-white/80 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
      </span>
    </button>
  );
};

export const HomeView: React.FC = () => {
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

  return (
    <div className="space-y-3.5 pb-2">
      <section className="px-1 pb-1 pt-1" aria-labelledby="home-heading">
        <p className="eyebrow text-tomato">Dinner, without the debate</p>
        <h1 id="home-heading" className="mt-1.5 max-w-[440px] font-display text-[31px] font-semibold leading-[1.04] tracking-[-0.025em] text-ink text-balance">
          Make dinner easier.
        </h1>
        <p className="mt-2 max-w-[470px] text-[14.5px] leading-relaxed text-ink-2">
          Choose tonight’s meal, cook from what you have, plan the shop or let everyone vote — it’s all here.
        </p>
      </section>

      <PhotoAction
        action={spin}
        onClick={() => open(spin)}
        size="hero"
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

      <div className="grid grid-cols-2 gap-3" aria-label="Dinner tools">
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
