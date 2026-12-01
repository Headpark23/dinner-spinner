import type { EffortLevel, MachineMode, Meal, ReelComboItem, TimeStake } from '../types';
import { buildComboMeal } from './dinnerEngine';

export type ComboMachineMode = Exclude<MachineMode, 'single'>;

export interface ComboSelectionInput {
  mode: ComboMachineMode;
  reels: ReelComboItem[][];
  currentLabels: string[];
  heldReels: boolean[];
  limit: number;
  costOf: (meal: Meal) => number;
  timeStake: TimeStake;
  effort: EffortLevel;
  random?: () => number;
}

export interface ComboCandidate {
  labels: string[];
  meal: Meal;
  cost: number;
}

export interface ComboSelectionResult extends ComboCandidate {
  costRelaxed: boolean;
  holdsBlockedBudget: boolean;
}

// Built-in reels have seven choices. Saved recipe extraction is capped at 12
// additional parts per reel, so 19^4 (130,321) is the largest supported space.
export const MAX_COMBO_CANDIDATES = 150_000;

const candidateFromLabels = (input: ComboSelectionInput, labels: string[]): ComboCandidate => {
  const meal = buildComboMeal(input.mode, labels, input.timeStake, input.effort);
  return { labels, meal, cost: input.costOf(meal) };
};

/** Deterministic, bounded Cartesian product after held reels have become single-choice reels. */
export function comboCandidates(input: ComboSelectionInput): ComboCandidate[] {
  const choices = input.reels.map((reel, index) => {
    const labels = reel.map((entry) => entry.label);
    if (!input.heldReels[index]) return labels;
    const held = input.currentLabels[index];
    return held && labels.includes(held) ? [held] : labels.slice(0, 1);
  });
  if (choices.some((reel) => reel.length === 0)) return [];

  const labels: string[][] = [];
  const visit = (index: number, current: string[]) => {
    if (labels.length >= MAX_COMBO_CANDIDATES) return;
    if (index === choices.length) {
      labels.push([...current]);
      return;
    }
    for (const label of choices[index]) {
      current.push(label);
      visit(index + 1, current);
      current.pop();
      if (labels.length >= MAX_COMBO_CANDIDATES) break;
    }
  };
  visit(0, []);
  return labels.map((entry) => candidateFromLabels(input, entry));
}

export function affordableComboCandidates(input: ComboSelectionInput): ComboCandidate[] {
  const candidates = comboCandidates(input);
  return Number.isFinite(input.limit) ? candidates.filter((candidate) => candidate.cost <= input.limit) : candidates;
}

const leastCost = (candidates: ComboCandidate[]): ComboCandidate =>
  candidates.reduce((best, candidate) => (candidate.cost < best.cost ? candidate : best));

const choose = (candidates: ComboCandidate[], random: () => number): ComboCandidate => {
  const raw = Math.floor(random() * candidates.length);
  const index = Math.max(0, Math.min(candidates.length - 1, Number.isFinite(raw) ? raw : 0));
  return candidates[index];
};

const heldChoicesBlockBudget = (input: ComboSelectionInput): boolean => {
  if (!input.heldReels.some(Boolean) || !Number.isFinite(input.limit)) return false;
  return affordableComboCandidates({ ...input, heldReels: input.heldReels.map(() => false) }).length > 0;
};

export function selectCombo(input: ComboSelectionInput): ComboSelectionResult {
  const candidates = comboCandidates(input);
  if (candidates.length === 0) {
    throw new Error('Cannot select a combination from an empty reel');
  }
  const affordable = Number.isFinite(input.limit)
    ? candidates.filter((candidate) => candidate.cost <= input.limit)
    : candidates;
  if (affordable.length > 0) {
    return {
      ...choose(affordable, input.random ?? Math.random),
      costRelaxed: false,
      holdsBlockedBudget: false,
    };
  }
  return {
    ...leastCost(candidates),
    costRelaxed: true,
    holdsBlockedBudget: heldChoicesBlockBudget(input),
  };
}

export function nudgeCombo(input: ComboSelectionInput & { reelIndex: number }): ComboSelectionResult {
  const reel = input.reels[input.reelIndex];
  if (!reel?.length) throw new Error('Cannot nudge an empty reel');
  const current = input.currentLabels[input.reelIndex];
  const start = Math.max(0, reel.findIndex((entry) => entry.label === current));
  const labelsAfterCurrent = Array.from({ length: Math.max(1, reel.length - 1) }, (_, offset) =>
    reel[(start + offset + 1) % reel.length].label
  );
  const candidates = labelsAfterCurrent.map((nextLabel) => {
    const labels = [...input.currentLabels];
    labels[input.reelIndex] = nextLabel;
    return candidateFromLabels(input, labels);
  });
  const affordable = Number.isFinite(input.limit)
    ? candidates.filter((candidate) => candidate.cost <= input.limit)
    : candidates;
  if (affordable.length > 0) {
    return { ...affordable[0], costRelaxed: false, holdsBlockedBudget: false };
  }
  return {
    ...leastCost(candidates),
    costRelaxed: true,
    holdsBlockedBudget: heldChoicesBlockBudget(input),
  };
}
