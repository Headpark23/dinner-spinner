import React, { useId } from 'react';
import { Clock3, Coins, Gauge, Info } from 'lucide-react';
import { useDinner } from '../context/DinnerContext';
import type { EffortFilter, TimeFilter } from '../types';
import type { CostLimit } from '../utils/cost';
import { COST_OPTIONS, EFFORT_OPTIONS, TIME_OPTIONS } from '../utils/preSpinOptions';
import { Select } from './ui';

interface ChoiceProps<T extends string> {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  className?: string;
}

const Choice = <T extends string,>({ id, label, value, onChange, options, icon: Icon, className }: ChoiceProps<T>) => (
  <label htmlFor={id} className={className}>
    <span className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-bold uppercase tracking-[0.07em] text-ink-2">
      <Icon className="h-3.5 w-3.5 text-tomato" aria-hidden /> {label}
    </span>
    <Select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className="h-12 w-full rounded-[14px] border-line/90 bg-paper/90 px-2.5 text-[13px] font-semibold shadow-[inset_0_1px_0_var(--card-edge)]"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  </label>
);

/** Always-visible limits for the next Start press. */
export const PreSpinControls: React.FC = () => {
  const { mode, timeStake, setTimeStake, costLimit, setCostLimit, effort, setEffort } = useDinner();
  const baseId = useId();

  return (
    <section aria-label="Choose your spin limits" className="rounded-[22px] border border-line/90 bg-card/88 p-3 shadow-[0_7px_18px_-15px_rgba(28,22,17,0.65),inset_0_1px_0_var(--card-edge)]">
      <div className="grid grid-cols-2 gap-2.5 min-[390px]:grid-cols-3">
        <Choice<TimeFilter>
          id={`${baseId}-time`}
          label="Time"
          value={timeStake}
          onChange={setTimeStake}
          options={TIME_OPTIONS}
          icon={Clock3}
        />
        <Choice<CostLimit>
          id={`${baseId}-cost`}
          label="Cost"
          value={costLimit}
          onChange={setCostLimit}
          options={COST_OPTIONS}
          icon={Coins}
        />
        <Choice<EffortFilter>
          id={`${baseId}-effort`}
          label="Effort"
          value={effort}
          onChange={setEffort}
          options={EFFORT_OPTIONS}
          icon={Gauge}
          className="col-span-2 min-[390px]:col-span-1"
        />
      </div>
      {mode === 'sunday' && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-brass/12 px-2.5 py-2 text-[11.5px] leading-snug text-ink-2">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron" aria-hidden />
          Roast mode is an all-afternoon, chef-mode build. Your chosen budget still applies to every result.
        </p>
      )}
    </section>
  );
};
