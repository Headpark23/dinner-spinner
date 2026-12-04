import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useDinner } from '../context/DinnerContext';
import { DishTile, cx } from './ui';

export type DinnerStage = 'pick' | 'vote' | 'cook' | 'rate';

const STEPS: { id: DinnerStage; label: string }[] = [
  { id: 'pick', label: 'Pick' },
  { id: 'vote', label: 'Vote' },
  { id: 'cook', label: 'Cook' },
  { id: 'rate', label: 'Rate' },
];

/** Where tonight's dinner has got to, derived from real state, never stored separately. */
export const useDinnerStage = (): DinnerStage => {
  const { proposedMeal, agreedMeal, cookLog } = useDinner();
  const logged =
    agreedMeal &&
    cookLog.some((c) => c.mealId === agreedMeal.id && Date.now() - new Date(c.date).getTime() < 12 * 3600 * 1000);
  if (logged) return 'rate';
  if (agreedMeal) return 'cook';
  if (proposedMeal) return 'vote';
  return 'pick';
};

const STEP_HINT: Record<DinnerStage, string> = {
  pick: 'Pick tonight’s dinner',
  vote: 'Put it to a vote',
  cook: 'Cook it',
  rate: 'How was it?',
};

/**
 * Interactive evening progress strip: lets you jump between Pick (Spinner) and Vote/Cook/Rate in one tap.
 */
export const DinnerSteps: React.FC = () => {
  const { activeView, setActiveView, proposedMeal, agreedMeal } = useDinner();
  const stage = useDinnerStage();
  const idx = STEPS.findIndex((s) => s.id === stage);

  const canReach = (id: DinnerStage): boolean => {
    if (id === 'pick' || id === 'vote') return true;
    if (id === 'cook') return Boolean(agreedMeal || proposedMeal);
    return Boolean(agreedMeal);
  };

  const targetViewFor = (id: DinnerStage): number => (id === 'pick' ? 0 : 3);

  const isViewing = (id: DinnerStage): boolean => {
    if (activeView === 0) return id === 'pick';
    if (activeView === 3) {
      if (stage === 'pick') return id === 'vote';
      return id === stage;
    }
    return false;
  };

  return (
    <nav
      aria-label={`Tonight’s dinner: step ${idx + 1} of ${STEPS.length}, ${STEP_HINT[stage]}`}
      className="flex items-center justify-between gap-1 rounded-2xl border border-line/80 bg-card/85 p-1.5 select-none"
    >
      {STEPS.map((step, i) => {
        const done = i < idx;
        const current = i === idx;
        const viewing = isViewing(step.id);
        const reachable = canReach(step.id);
        return (
          <React.Fragment key={step.id}>
            <button
              type="button"
              disabled={!reachable}
              onClick={() => setActiveView(targetViewFor(step.id))}
              aria-current={viewing ? 'step' : undefined}
              title={reachable ? `Go to ${step.label}` : 'Pick a dish first'}
              className={cx(
                'flex min-h-8 items-center gap-1.5 rounded-xl px-2 py-1 transition-[background-color,color,box-shadow] duration-150',
                viewing && 'bg-tomato-soft text-tomato ring-1 ring-tomato/20',
                !viewing && reachable && 'hover:bg-sunk/80',
                !reachable && 'cursor-not-allowed opacity-55'
              )}
            >
              <span
                className={cx(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
                  done && !viewing && 'bg-sage text-white',
                  (current || viewing) && 'bg-tomato text-white shadow-[0_1px_4px_rgba(184,55,34,0.4)]',
                  !done && !current && !viewing && 'bg-sunk text-ink-3'
                )}
              >
                {done && !viewing ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}
              </span>
              <span
                className={cx(
                  'text-[12.5px] leading-none',
                  viewing
                    ? 'font-bold text-tomato'
                    : current
                      ? 'font-semibold text-ink'
                      : done
                        ? 'font-medium text-sage'
                        : 'text-ink-3'
                )}
              >
                {step.label}
              </span>
            </button>
            {i < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className={cx('h-px flex-1', i < idx ? 'bg-sage/60' : 'bg-line-strong/60')}
              />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};

/** On the Pick screen while a dish is already in play, show its thumbnail and offer one-tap return. */
export const InProgressBanner: React.FC = () => {
  const { activeView, setActiveView, proposedMeal, agreedMeal, tonight, householdCode } = useDinner();
  const stage = useDinnerStage();
  if (activeView !== 0 || stage === 'pick') return null;
  const meal = agreedMeal ?? proposedMeal;
  if (!meal) return null;
  // An open family vote has its own banner (who it's waiting for), so this one would only repeat it.
  const familyVoteOpen = tonight?.status === 'open' && tonight.meal?.id === meal.id;
  if (stage === 'vote' && familyVoteOpen) return null;
  const label =
    stage === 'vote'
      ? householdCode
        ? 'Not sent to the family yet'
        : 'Voting on this phone'
      : stage === 'cook'
        ? 'Agreed · Time to cook'
        : 'Eaten · Rate tonight’s dinner';

  return (
    <button
      onClick={() => setActiveView(3)}
      className="btn-primary-tactile fade-up flex w-full items-center gap-3 rounded-2xl p-3 text-left text-white"
    >
      <DishTile
        id={meal.id}
        title={meal.title}
        cuisine={meal.cuisine}
        ingredients={meal.ingredients}
        imageUrl={meal.imageUrl}
        size={46}
        className="ring-1 ring-white/25"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] font-semibold tracking-wide uppercase opacity-85">{label}</span>
        <span className="block truncate font-display text-[18px] leading-snug font-semibold">{meal.title}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/18 px-3 py-1.5 text-[13px] font-semibold">
        Open <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </button>
  );
};
