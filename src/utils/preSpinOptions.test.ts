import test from 'node:test';
import assert from 'node:assert/strict';

const loadOptions = async (): Promise<any> => import('./preSpinOptions').catch(() => ({}));

test('the visible Time control exposes the four approved limits', async () => {
  const options = await loadOptions();
  assert.deepEqual(options.TIME_OPTIONS, [
    { value: '20m', label: '20 min' },
    { value: '30m', label: '30 min' },
    { value: '60m', label: '1 hour' },
    { value: 'any', label: 'Any time' },
  ]);
});

test('the visible Cost control exposes use-what-we-have, £5, £10 and unlimited', async () => {
  const options = await loadOptions();
  assert.deepEqual(options.COST_OPTIONS, [
    { value: 'free', label: 'Use what we have' },
    { value: '5', label: 'Up to £5' },
    { value: '10', label: 'Up to £10' },
    { value: 'any', label: 'No limit' },
  ]);
});

test('the visible Effort control exposes the three approved levels', async () => {
  const options = await loadOptions();
  assert.deepEqual(options.EFFORT_OPTIONS, [
    { value: 'one-pot', label: 'One pot' },
    { value: 'standard', label: 'Standard' },
    { value: 'any', label: 'Any effort' },
  ]);
});
