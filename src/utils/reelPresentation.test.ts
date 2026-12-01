import test from 'node:test';
import assert from 'node:assert/strict';

const loadPresentation = async (): Promise<any> => import('./reelPresentation').catch(() => ({}));
const meals = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

test('the first dish is centred between the last and second dish', async () => {
  const presentation = await loadPresentation();
  assert.deepEqual(presentation.reelNeighbours(meals, 'a'), {
    previous: meals[2],
    current: meals[0],
    next: meals[1],
  });
});

test('the last dish wraps forward to the first dish', async () => {
  const presentation = await loadPresentation();
  assert.deepEqual(presentation.reelNeighbours(meals, 'c'), {
    previous: meals[1],
    current: meals[2],
    next: meals[0],
  });
});

test('a one-dish reel has no misleading adjacent alternatives', async () => {
  const presentation = await loadPresentation();
  assert.deepEqual(presentation.reelNeighbours([meals[0]], 'a'), {
    previous: null,
    current: meals[0],
    next: null,
  });
});

test('the front deck uses Start, Hold and Nudge without gambling or lever language', async () => {
  const presentation = await loadPresentation();
  assert.deepEqual(presentation.PUB_MACHINE_CONTROLS, {
    start: 'Start',
    hold: 'Hold',
    held: 'Held',
    nudge: 'Nudge',
    ready: 'Kitchen open',
    running: 'Choosing dinner…',
  });
  const copy = Object.values(presentation.PUB_MACHINE_CONTROLS).join(' ');
  assert.doesNotMatch(copy, /lever|cash|jackpot|payout|odds|win\b/i);
});
