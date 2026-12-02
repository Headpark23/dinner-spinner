import test from 'node:test';
import assert from 'node:assert/strict';
import { planChristmas, formatClock, suggestedWeight, isChristmasSeason, MAINS, DEFAULT_SIDES } from './christmas';

const at = (plan: ReturnType<typeof planChristmas>, id: string) => {
  const s = plan.steps.find((x) => x.id === id);
  assert.ok(s, `missing step ${id}`);
  return formatClock(s!.at);
};

test('turkey minutes follow 20 min/kg plus 70 under 4kg, plus 90 at 4kg and over', () => {
  assert.equal(MAINS.turkey.minutes(3, 'medium'), 130);
  assert.equal(MAINS.turkey.minutes(5, 'medium'), 190);
});

test('a 5kg turkey for 2pm works backwards from the table', () => {
  const plan = planChristmas({ date: '2026-12-25', serveTime: '14:00', main: 'turkey', weightKg: 5, sides: DEFAULT_SIDES });
  assert.equal(at(plan, 'serve'), '14:00');
  assert.equal(at(plan, 'main-rest'), '13:15', 'rests 45 min');
  assert.equal(at(plan, 'main-in'), '10:05', '190 min before it comes out');
  assert.equal(at(plan, 'preheat'), '09:45');
  assert.equal(at(plan, 'main-out-fridge'), '09:05');
  assert.equal(at(plan, 'oven-up'), '13:15', 'oven goes up as the turkey comes out');
  assert.equal(at(plan, 'potatoes-in'), '13:00', 'potatoes need an hour');
  assert.equal(at(plan, 'potatoes-parboil'), '12:35');
  assert.equal(at(plan, 'sprouts-on'), '13:50');
  assert.equal(at(plan, 'gravy'), '13:20');
  const times = plan.steps.map((s) => s.at.getTime());
  assert.deepEqual(times, [...times].sort((a, b) => a - b), 'steps are in time order');
  assert.ok(plan.steps.every((s) => s.at.getMinutes() % 5 === 0), 'every time is on a five-minute mark');
});

test('a pack time overrides the worked-out roasting time', () => {
  const plan = planChristmas({ date: '2026-12-25', serveTime: '15:00', main: 'turkey', weightKg: 5, roastMinutesOverride: 150, sides: [] });
  assert.equal(plan.roastMinutes, 150);
  assert.equal(at(plan, 'main-in'), '11:45');
});

test('beef browns hot then turns down; doneness changes the time', () => {
  const rare = planChristmas({ date: '2026-12-25', serveTime: '18:00', main: 'beef', weightKg: 2, doneness: 'rare', sides: [] });
  const well = planChristmas({ date: '2026-12-25', serveTime: '18:00', main: 'beef', weightKg: 2, doneness: 'well', sides: [] });
  assert.ok(well.roastMinutes > rare.roastMinutes);
  assert.ok(rare.steps.some((s) => s.id === 'main-down'));
});

test('gammon simmers on the hob before glazing in the oven', () => {
  const plan = planChristmas({ date: '2026-12-25', serveTime: '13:00', main: 'gammon', weightKg: 2, sides: ['gravy'] });
  assert.equal(at(plan, 'main-in'), '12:15', 'glaze 30 min before a 15 min rest');
  assert.ok(plan.steps.find((s) => s.id === 'main-simmer')!.at < plan.steps.find((s) => s.id === 'main-in')!.at);
});

test('a frozen turkey gets a fridge-thaw start days ahead', () => {
  const plan = planChristmas({ date: '2026-12-25', serveTime: '14:00', main: 'turkey', weightKg: 5, frozen: true, sides: [] });
  assert.ok(plan.defrostFrom);
  const hours = (plan.steps.find((s) => s.id === 'main-in')!.at.getTime() - plan.defrostFrom!.getTime()) / 3_600_000;
  assert.ok(hours >= 60, 'at least 12 hours per kg before cooking');
  assert.match(plan.dayBefore[0], /thawing/);
});

test('an early dinner warns about the early start', () => {
  const plan = planChristmas({ date: '2026-12-25', serveTime: '11:00', main: 'turkey', weightKg: 7, sides: [] });
  assert.ok(plan.warnings.some((w) => /early start|day before/.test(w)));
});

test('Yorkshires get the hottest oven at the very end', () => {
  const plan = planChristmas({ date: '2026-12-25', serveTime: '14:00', main: 'beef', weightKg: 2, sides: ['yorkshires'] });
  assert.equal(at(plan, 'yorkies-in'), '13:40');
  assert.equal(at(plan, 'yorkies-oven'), '13:30');
});

test('suggested weight scales with people and the season is December', () => {
  assert.equal(suggestedWeight('turkey', 8), 5);
  assert.equal(suggestedWeight('nutroast', 8), 0);
  assert.equal(isChristmasSeason(new Date(2026, 11, 2)), true);
  assert.equal(isChristmasSeason(new Date(2026, 10, 30)), false);
});
