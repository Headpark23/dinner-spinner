import test from 'node:test';
import assert from 'node:assert/strict';
import type { Meal, ReelComboItem } from '../types';

const loadEngine = async (): Promise<any> => import('./comboSelection').catch(() => ({}));
const item = (label: string): ReelComboItem => ({ id: label.toLowerCase().replace(/\s/g, '-'), label, category: 'Test' });

const threeReels: ReelComboItem[][] = [
  [item('Rice'), item('Truffle')],
  [item('Beans'), item('Steak')],
  [item('Herbs'), item('Saffron')],
];

const prices: Record<string, number> = {
  Rice: 0,
  Truffle: 6,
  Potato: 1,
  Beans: 0,
  Steak: 6,
  Herbs: 0,
  Saffron: 3,
  Greens: 0,
  Asparagus: 4,
  Chicken: 2,
  Beef: 7,
  Roasties: 1,
  Mash: 1,
  Yorkshire: 1,
  Stuffing: 2,
  Gravy: 1,
  Wine: 4,
};

const costOf = (meal: Meal): number => meal.ingredients.reduce((sum, ingredient) => sum + (prices[ingredient] ?? 0), 0);
const baseInput = {
  mode: '3-reel' as const,
  reels: threeReels,
  currentLabels: ['Rice', 'Beans', 'Herbs'],
  heldReels: [false, false, false],
  limit: Infinity,
  costOf,
  timeStake: '30m' as const,
  effort: 'standard' as const,
  random: () => 0.99,
};

test('unlimited cost exposes the full three-reel candidate space', async () => {
  const engine = await loadEngine();
  assert.equal(typeof engine.comboCandidates, 'function');
  const candidates = engine.comboCandidates(baseInput);
  assert.equal(candidates.length, 8);
  assert.equal(candidates.every((candidate: any) => candidate.labels.length === 3), true);
});

test('the bounded search still covers the largest supported saved-recipe reel space', async () => {
  const engine = await loadEngine();
  const largeReels = Array.from({ length: 4 }, (_, reelIndex) =>
    Array.from({ length: 16 }, (_, itemIndex) => item(`R${reelIndex}-${itemIndex}`))
  );
  const candidates = engine.comboCandidates({
    ...baseInput,
    mode: '4-reel',
    reels: largeReels,
    currentLabels: largeReels.map((reel) => reel[0].label),
    heldReels: [false, false, false, false],
    costOf: () => 0,
  });
  assert.equal(candidates.length, 16 ** 4);
});

test('free, £5 and £10 retain only combinations within that cap', async () => {
  const engine = await loadEngine();
  assert.equal(engine.affordableComboCandidates({ ...baseInput, limit: 2 }).length, 1);
  assert.equal(engine.affordableComboCandidates({ ...baseInput, limit: 5 }).length, 2);
  assert.equal(engine.affordableComboCandidates({ ...baseInput, limit: 10 }).length, 6);
  assert.equal(engine.affordableComboCandidates(baseInput).length, 8);
});

test('three-reel, four-reel and Sunday selections preserve their mode shape', async () => {
  const engine = await loadEngine();
  const fourReels = [...threeReels, [item('Greens'), item('Asparagus')]];
  const sundayReels = [
    [item('Chicken'), item('Beef')],
    [item('Roasties'), item('Mash')],
    [item('Yorkshire'), item('Stuffing')],
    [item('Gravy'), item('Wine')],
  ];
  const three = engine.selectCombo({ ...baseInput, random: () => 0 });
  const four = engine.selectCombo({ ...baseInput, mode: '4-reel', reels: fourReels, currentLabels: ['Rice', 'Beans', 'Herbs', 'Greens'], heldReels: [false, false, false, false], random: () => 0 });
  const sunday = engine.selectCombo({ ...baseInput, mode: 'sunday', reels: sundayReels, currentLabels: ['Chicken', 'Roasties', 'Yorkshire', 'Gravy'], heldReels: [false, false, false, false], timeStake: 'all-day', effort: 'chef-mode', random: () => 0 });
  assert.equal(three.labels.length, 3);
  assert.equal(four.labels.length, 4);
  assert.equal(sunday.labels.length, 4);
  assert.equal(sunday.meal.timeStake, 'all-day');
  assert.equal(sunday.meal.effort, 'chef-mode');
});

test('held values constrain candidates before the budget filter runs', async () => {
  const engine = await loadEngine();
  const candidates = engine.comboCandidates({
    ...baseInput,
    currentLabels: ['Truffle', 'Beans', 'Herbs'],
    heldReels: [true, false, false],
  });
  assert.equal(candidates.length, 4);
  assert.equal(candidates.every((candidate: any) => candidate.labels[0] === 'Truffle'), true);
});

test('a valid affordable candidate is always preferred over a random over-budget one', async () => {
  const engine = await loadEngine();
  const result = engine.selectCombo({ ...baseInput, limit: 2, random: () => 0.99 });
  assert.deepEqual(result.labels, ['Rice', 'Beans', 'Herbs']);
  assert.equal(result.costRelaxed, false);
  assert.equal(result.holdsBlockedBudget, false);
});

test('an impossible budget returns the least-cost candidate and declares the relaxation', async () => {
  const engine = await loadEngine();
  const result = engine.selectCombo({ ...baseInput, limit: -1 });
  assert.deepEqual(result.labels, ['Rice', 'Beans', 'Herbs']);
  assert.equal(result.cost, 0);
  assert.equal(result.costRelaxed, true);
  assert.equal(result.holdsBlockedBudget, false);
});

test('held choices that make an otherwise possible budget impossible are identified', async () => {
  const engine = await loadEngine();
  const result = engine.selectCombo({
    ...baseInput,
    currentLabels: ['Truffle', 'Beans', 'Herbs'],
    heldReels: [true, false, false],
    limit: 2,
  });
  assert.equal(result.labels[0], 'Truffle');
  assert.equal(result.costRelaxed, true);
  assert.equal(result.holdsBlockedBudget, true);
});

test('Nudge skips an over-budget next item for the next affordable one', async () => {
  const engine = await loadEngine();
  const result = engine.nudgeCombo({
    ...baseInput,
    reels: [[item('Rice'), item('Truffle'), item('Potato')], threeReels[1], threeReels[2]],
    limit: 2,
    reelIndex: 0,
  });
  assert.deepEqual(result.labels, ['Potato', 'Beans', 'Herbs']);
  assert.equal(result.costRelaxed, false);
});
