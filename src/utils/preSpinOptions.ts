import type { EffortFilter, TimeFilter } from '../types';
import type { CostLimit } from './cost';

export interface PreSpinOption<T extends string> {
  value: T;
  label: string;
}

export const TIME_OPTIONS: PreSpinOption<TimeFilter>[] = [
  { value: '20m', label: '20 min' },
  { value: '30m', label: '30 min' },
  { value: '60m', label: '1 hour' },
  { value: 'any', label: 'Any time' },
];

export const COST_OPTIONS: PreSpinOption<CostLimit>[] = [
  { value: 'free', label: 'Use what we have' },
  { value: '5', label: 'Up to £5' },
  { value: '10', label: 'Up to £10' },
  { value: 'any', label: 'No limit' },
];

export const EFFORT_OPTIONS: PreSpinOption<EffortFilter>[] = [
  { value: 'one-pot', label: 'One pot' },
  { value: 'standard', label: 'Standard' },
  { value: 'any', label: 'Any effort' },
];
