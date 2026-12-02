import React, { useEffect, useRef } from 'react';
import { Lock, ChevronDown, RotateCcw } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useDinner } from '../context/DinnerContext';
import { COMBO_HEADERS } from '../data/initialData';
import { resolveMealPhoto } from '../data/photos';
import type { Meal } from '../types';
import { costPerHeadText, costText } from '../utils/cost';
import { itemIcon } from '../utils/itemIcon';
import { PUB_MACHINE_CONTROLS, reelNeighbours } from '../utils/reelPresentation';
import { FruitMachineIcon } from './FruitMachineIcon';
import { cx, effortLabel, timeLabel } from './ui';

interface ReelWindowProps { onSpin: () => void; }
const REEL_HEADERS = COMBO_HEADERS;
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const reelSymbol = (label: string, reelIndex: number): string => {
  const icon = itemIcon(label);
  return icon === '🛒' ? ['🍽️', '🍖', '🫙', '🥗'][reelIndex % 4] : icon;
};

const RollingStrip: React.FC<{ labels: string[]; itemClass?: string }> = ({ labels, itemClass }) => (
  <div className="reel-rolling" aria-hidden="true">
    {[...labels, ...labels].map((label, index) => (
      <div key={`${label}-${index}`} className={cx('flex items-center justify-center truncate', itemClass)}>{label}</div>
    ))}
  </div>
);

const RollingSymbolStrip: React.FC<{ labels: string[]; reelIndex: number; compact: boolean }> = ({ labels, reelIndex, compact }) => (
  <div className="reel-rolling px-1" aria-hidden="true">
    {[...labels, ...labels].map((label, index) => (
      <div key={`${label}-${index}`} className="flex h-[62px] flex-col items-center justify-center gap-1 text-center">
        <span className={cx('leading-none', compact ? 'text-[25px]' : 'text-[30px]')}>{reelSymbol(label, reelIndex)}</span>
        <span className="max-w-full truncate px-1 text-[9px] font-bold uppercase tracking-[0.06em] text-[#4a3a27]/70">{label}</span>
      </div>
    ))}
  </div>
);

const SingleDishCard: React.FC<{
  meal: Meal | null;
  selected: boolean;
  costToBuy: (meal: Meal) => number;
  costEach: (meal: Meal) => number;
}> = ({ meal, selected, costToBuy, costEach }) => {
  const photo = meal ? resolveMealPhoto(meal) : null;
  return (
    <div
      className={cx(
        'pub-reel-card relative flex min-w-0 flex-col overflow-hidden rounded-[14px] border transition-[opacity,transform] duration-300',
        selected
          ? 'z-1 min-h-[166px] scale-100 border-[#d3aa61] shadow-[0_9px_18px_-8px_rgba(0,0,0,0.7)]'
          : 'my-3 min-h-[140px] scale-[0.94] border-[#d3aa61]/45 opacity-48'
      )}
      aria-current={selected ? 'true' : undefined}
    >
      {photo && (
        <img
          src={photo.url}
          alt=""
          decoding="async"
          onError={(event) => {
            if (!event.currentTarget.src.endsWith(photo.fallbackUrl)) event.currentTarget.src = photo.fallbackUrl;
          }}
          className={cx('h-[76px] w-full object-cover', selected ? 'opacity-95' : 'opacity-65 grayscale-[20%]')}
        />
      )}
      <div className={cx('flex flex-1 flex-col justify-center px-2 py-2 text-center text-[#34281c]', selected ? 'bg-[#fff5dc]' : 'bg-[#eadfca]')}>
        <p className={cx('font-display font-semibold leading-[1.12] line-clamp-3', selected ? 'text-[14px]' : 'text-[11px]')}>
          {meal?.title ?? 'Ready to choose'}
        </p>
        {meal && selected && (
          <p className="mt-1.5 text-[9.5px] font-semibold leading-tight text-[#6c5740] line-clamp-2">
            {timeLabel(meal.timeStake)} · {effortLabel(meal.effort)} · {costText(costToBuy(meal))} · {costPerHeadText(costEach(meal))}
          </p>
        )}
      </div>
      {selected && <span className="absolute inset-x-0 top-1/2 h-[2px] bg-[#b7402e]/85 shadow-[0_0_8px_rgba(183,64,46,0.45)]" aria-hidden="true" />}
    </div>
  );
};

export const ReelWindow: React.FC<ReelWindowProps> = ({ onSpin }) => {
  const {
    mode, timeStake, isSpinning, activeMealResult, customReelResult, heldReels, toggleHold,
    nudgesRemaining, useNudge: nudgeReel, resetNudges, meals, eligiblePool, costToBuy, costEach,
    comboReels, activeView, toggleSound,
  } = useDinner();
  const wasSpinning = useRef(false);

  useEffect(() => {
    if (wasSpinning.current && !isSpinning && activeMealResult?.rating === 5 && !prefersReducedMotion()) {
      try {
        confetti({ particleCount: 44, spread: 72, startVelocity: 28, origin: { y: 0.45 }, colors: ['#cfa65b', '#b83722', '#336244', '#f6eedf'], disableForReducedMotion: true });
      } catch {
        // Decorative only; headless and restricted browsers may refuse canvas.
      }
    }
    wasSpinning.current = isSpinning;
  }, [isSpinning, activeMealResult]);

  const handleStart = () => { if (!isSpinning) onSpin(); };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      const onSpinner = activeView === 0;
      if (event.code === 'Space' && onSpinner) {
        if (tag === 'BUTTON') return;
        event.preventDefault();
        handleStart();
      } else if (event.key.toLowerCase() === 'n' && onSpinner) {
        event.preventDefault();
        nudgeReel(0);
      } else if (event.key.toLowerCase() === 'm') {
        event.preventDefault();
        toggleSound();
      } else if (['1', '2', '3', '4'].includes(event.key) && onSpinner && mode !== 'single') {
        const index = Number(event.key) - 1;
        if (mode === '3-reel' && index > 2) return;
        toggleHold(index);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const pool = eligiblePool.length > 0 ? eligiblePool : meals;
  const reelLists = mode === 'single' ? [] : comboReels[mode];
  const neighbours = reelNeighbours(pool, activeMealResult?.id);
  const optionCount = mode === 'single' ? pool.length : reelLists.reduce((count, reel) => count * reel.length, 1);
  const timeChoice = timeStake === 'any' || timeStake === 'all-day' ? 'Any time' : timeLabel(timeStake);
  const drumCaption = mode === 'single' ? 'House choice · dishes' : mode === '3-reel' ? 'House choice · 3 reels' : mode === '4-reel' ? 'House choice · 4 reels' : 'Sunday roast · 4 reels';

  return (
    <section aria-label="Dinner fruit machine" className="pub-machine rounded-[30px] p-2.5 text-[#fff3d8] sm:p-3.5">
      <div className="pub-machine-marquee relative overflow-hidden rounded-[20px] border border-[#d1a85f]/75 px-4 pb-3 pt-4 text-center">
        <div className="absolute inset-x-3 top-1.5 flex justify-between" aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => <span key={index} className="pub-machine-bulb h-2 w-2 rounded-full" />)}
        </div>
        <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-[#d9b873]">Dinner Spinner</p>
        <p className="mt-0.5 font-display text-[19px] font-semibold leading-none tracking-[0.03em] text-[#fff4dc]">{drumCaption}</p>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5" aria-label="Machine status">
        <div className="pub-machine-meter rounded-xl px-2 py-2 text-center"><span className="block text-[9px] font-bold uppercase tracking-[0.08em] text-[#d9b873]">Choices</span><span className="mt-0.5 block truncate text-[12px] font-semibold">{optionCount}</span></div>
        <div className="pub-machine-meter rounded-xl px-2 py-2 text-center"><span className="block text-[9px] font-bold uppercase tracking-[0.08em] text-[#d9b873]">Time</span><span className="mt-0.5 block truncate text-[12px] font-semibold">{mode === 'sunday' ? 'Afternoon' : timeChoice}</span></div>
        <div className="pub-machine-meter rounded-xl px-2 py-2 text-center" aria-label={`${nudgesRemaining} nudges left`}>
          <span className="block text-[9px] font-bold uppercase tracking-[0.08em] text-[#d9b873]">Nudges</span>
          <span className="mt-1 flex justify-center gap-1.5">{[0, 1, 2].map((index) => <span key={index} className={cx('h-2.5 w-2.5 rounded-full border', index < nudgesRemaining ? 'border-[#f0cf8d] bg-[#d5aa5e]' : 'border-[#d5aa5e]/35 bg-black/25')} />)}</span>
        </div>
      </div>

      <div className="pub-reel-window relative mt-2.5 overflow-hidden rounded-[20px] border-[3px] border-[#c69c52] p-2 shadow-[inset_0_0_0_1px_rgba(255,244,218,0.28)]">
        <div className="reel-glass-sheen pointer-events-none absolute inset-0 z-20" aria-hidden="true" />
        <span className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-[2px] -translate-y-1/2 bg-[#b7402e]/75 shadow-[0_0_8px_rgba(183,64,46,0.5)]" aria-hidden="true" />
        {mode === 'single' ? (
          isSpinning ? (
            <div className="grid h-[166px] grid-cols-[.82fr_1.36fr_.82fr] gap-1.5 overflow-hidden">
              {[0, 1, 2].map((index) => <div key={index} className={cx('pub-reel-card overflow-hidden rounded-[14px] bg-[#fff5dc]', index !== 1 && 'my-3 opacity-50')}><RollingStrip labels={pool.map((meal) => meal.title)} itemClass="h-[42px] px-2 text-center font-display text-[12px] font-semibold text-[#34281c]" /></div>)}
            </div>
          ) : (
            <div key={activeMealResult?.id} className="reel-settle grid grid-cols-[.82fr_1.36fr_.82fr] gap-1.5">
              <SingleDishCard meal={neighbours.previous} selected={false} costToBuy={costToBuy} costEach={costEach} />
              <SingleDishCard meal={neighbours.current} selected costToBuy={costToBuy} costEach={costEach} />
              <SingleDishCard meal={neighbours.next} selected={false} costToBuy={costToBuy} costEach={costEach} />
            </div>
          )
        ) : (
          <div className="grid h-[176px] gap-1.5" style={{ gridTemplateColumns: `repeat(${reelLists.length}, minmax(0, 1fr))` }}>
            {reelLists.map((list, index) => {
              const isHeld = heldReels[index];
              const rolling = isSpinning && !isHeld;
              const currentLabel = customReelResult[index] || list[0]?.label || '';
              const currentPosition = Math.max(0, list.findIndex((entry) => entry.label === currentLabel));
              const previousLabel = list.length > 1 ? list[(currentPosition - 1 + list.length) % list.length]?.label : '';
              const nextLabel = list.length > 1 ? list[(currentPosition + 1) % list.length]?.label : '';
              const compact = reelLists.length >= 4;
              return (
                <div key={index} className="pub-reel-card relative overflow-hidden rounded-[12px] border border-[#d2b273]/70 bg-[#fff4d9] text-[#382b1e]">
                  {isHeld && <span className="absolute left-1/2 top-1.5 z-20 -translate-x-1/2 rounded-full bg-[#163d30] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[#fff4d9]">Held</span>}
                  {rolling ? <RollingSymbolStrip labels={list.map((entry) => entry.label)} reelIndex={index} compact={compact} /> : (
                    <div key={currentLabel} className="reel-settle flex h-full flex-col items-center justify-between px-1 py-2 text-center">
                      <span className="text-[17px] leading-none opacity-25" aria-hidden="true">{previousLabel ? reelSymbol(previousLabel, index) : ''}</span>
                      <div className="flex min-w-0 flex-col items-center">
                        <span className={cx('flex items-center justify-center rounded-2xl border border-[#d1a85f] bg-[#fffaf0] shadow-[inset_0_1px_1px_white,0_4px_9px_rgba(67,44,20,0.22)]', compact ? 'h-11 w-11 text-[26px]' : 'h-14 w-14 text-[33px]')} aria-hidden="true">{reelSymbol(currentLabel, index)}</span>
                        <span className="mt-1 text-[8.5px] font-bold uppercase tracking-[0.09em] text-[#8a682f]">{REEL_HEADERS[mode][index]}</span>
                        <span className={cx('mt-0.5 max-w-full font-display font-semibold leading-[1.08] line-clamp-3', compact ? 'text-[10.5px]' : 'text-[12px]')}>{currentLabel}</span>
                      </div>
                      <span className="text-[17px] leading-none opacity-25" aria-hidden="true">{nextLabel ? reelSymbol(nextLabel, index) : ''}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="pub-control-deck mt-2.5 rounded-[20px] border border-[#d1a85f]/65 p-2.5">
        {mode === 'single' ? (
          <div className="mb-2 grid grid-cols-[1fr_auto] items-center gap-2">
            <p className="px-1 text-[11.5px] font-medium text-[#e8d7b7]">Move to the next eligible dish</p>
            {nudgesRemaining > 0 ? (
              <button type="button" onClick={() => nudgeReel(0)} disabled={isSpinning} className="pub-deck-button inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-bold disabled:opacity-40"><ChevronDown className="h-4 w-4" aria-hidden="true" /> {PUB_MACHINE_CONTROLS.nudge}</button>
            ) : (
              <button type="button" onClick={resetNudges} className="pub-deck-button inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[12px] font-bold"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Refill</button>
            )}
          </div>
        ) : (
          <div className="mb-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${reelLists.length}, minmax(0, 1fr))` }}>
            {reelLists.map((_, index) => {
              const isHeld = heldReels[index];
              return (
                <div key={index} className="grid min-w-0 grid-cols-[1fr_38px] gap-1">
                  <button type="button" onClick={() => toggleHold(index)} disabled={isSpinning} aria-pressed={isHeld} aria-label={`${PUB_MACHINE_CONTROLS.hold} ${REEL_HEADERS[mode][index]} reel`} className={cx('inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-bold disabled:opacity-40', isHeld ? 'bg-[#d2a85e] text-[#16372c] shadow-inner' : 'pub-deck-button')}>
                    {isHeld && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}<span className="truncate">{isHeld ? PUB_MACHINE_CONTROLS.held : PUB_MACHINE_CONTROLS.hold}</span>
                  </button>
                  <button type="button" onClick={() => nudgeReel(index)} disabled={nudgesRemaining <= 0 || isSpinning} aria-label={`${PUB_MACHINE_CONTROLS.nudge} ${REEL_HEADERS[mode][index]} reel`} className="pub-deck-button inline-flex min-h-11 items-center justify-center rounded-xl disabled:opacity-35"><ChevronDown className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              );
            })}
          </div>
        )}

        <button type="button" onClick={handleStart} disabled={isSpinning} aria-label="Start dinner choice" title="Start (Space)" className="pub-start-button group flex min-h-[58px] w-full items-center justify-center gap-3 rounded-[16px] px-4 text-[#17392e] disabled:cursor-wait disabled:opacity-75">
          <FruitMachineIcon className={cx('h-9 w-9 shrink-0', isSpinning && 'opacity-70')} />
          <span className="text-left"><span className="block text-[10px] font-black uppercase tracking-[0.16em] text-[#8a682f]">{isSpinning ? PUB_MACHINE_CONTROLS.running : PUB_MACHINE_CONTROLS.ready}</span><span className="block font-display text-[21px] font-semibold leading-none">{isSpinning ? 'Please wait' : PUB_MACHINE_CONTROLS.start}</span></span>
          <kbd className="ml-1 hidden rounded-md border border-[#9c7a3d]/30 bg-[#cda85f]/16 px-1.5 py-0.5 text-[10px] font-bold text-[#70552c] lg:inline">Space</kbd>
        </button>

        {mode !== 'single' && nudgesRemaining === 0 && <button type="button" onClick={resetNudges} className="mx-auto mt-2 flex min-h-11 items-center gap-1.5 px-3 text-[12px] font-bold text-[#f0cf8d] hover:text-white"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Refill nudges</button>}
      </div>
    </section>
  );
};
