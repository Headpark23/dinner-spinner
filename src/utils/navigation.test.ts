import test from 'node:test';
import assert from 'node:assert/strict';

const loadNavigation = async (): Promise<any> => import('./navigation').catch(() => ({}));

test('root opens Home while the spinner and every existing feature keep a stable path', async () => {
  const nav = await loadNavigation();
  assert.equal(nav.HOME_VIEW, 8);
  assert.equal(nav.viewFromPath('/'), 8);
  assert.equal(nav.viewFromPath('/spinner'), 0);
  assert.equal(nav.viewFromPath('/takeaway'), 1);
  assert.equal(nav.viewFromPath('/fridge'), 2);
  assert.equal(nav.viewFromPath('/tonight'), 3);
  assert.equal(nav.viewFromPath('/stats'), 4);
  assert.equal(nav.viewFromPath('/recipes'), 5);
  assert.equal(nav.viewFromPath('/shopping'), 6);
  assert.equal(nav.viewFromPath('/more'), 7);
  assert.equal(nav.viewFromPath('/christmas'), 10);
  assert.equal(nav.viewFromPath('/occasions'), 10);
  assert.equal(nav.viewFromQuery('christmas'), 10);
  assert.equal(nav.viewFromQuery('xmas'), 10);
  assert.equal(nav.viewFromQuery('occasions'), 10);
  assert.equal(nav.viewFromQuery('party'), 10);
});

test('legacy kitchen links and trailing slashes continue to resolve', async () => {
  const nav = await loadNavigation();
  assert.equal(nav.viewFromPath('/kitchen'), 2);
  assert.equal(nav.viewFromPath('/spinner///'), 0);
  assert.equal(nav.viewFromPath('/recipes/'), 5);
});

test('unknown paths can fall back to Home without stealing recognised query aliases', async () => {
  const nav = await loadNavigation();
  assert.equal(nav.viewFromPath('/not-a-real-view'), null);
  assert.equal(nav.viewFromPath('/not-a-real-view') ?? nav.HOME_VIEW, 8);
  assert.equal(nav.viewFromQuery('spinner'), 0);
  assert.equal(nav.viewFromQuery('machine'), 0);
  assert.equal(nav.viewFromQuery('0'), 0);
  assert.equal(nav.viewFromQuery('home'), 8);
  assert.equal(nav.viewFromQuery('8'), 8);
  assert.equal(nav.viewFromQuery('unknown'), null);
  assert.equal(nav.viewFromQuery(null), null);
});

test('path generation sends Home and Spinner to distinct canonical URLs', async () => {
  const nav = await loadNavigation();
  assert.equal(nav.pathForView(8), '/');
  assert.equal(nav.pathForView(0), '/spinner');
  assert.equal(nav.pathForView(5), '/recipes');
  assert.equal(nav.pathForView(999), '/');
});

test('first-time onboarding waits until the guest chooses the spinner', async () => {
  const nav = await loadNavigation();
  assert.equal(nav.shouldShowWelcomeSheet(8, false), false, 'Home stays visible for a first-time visitor');
  assert.equal(nav.shouldShowWelcomeSheet(0, false), true, 'Spinner starts the guided setup');
  assert.equal(nav.shouldShowWelcomeSheet(0, true), false, 'Returning visitors are not interrupted');
  assert.equal(nav.shouldShowWelcomeSheet(5, false), false, 'Feature shortcuts are not covered by setup');
});

test('viewLabel resolves human-readable labels for context-aware Back buttons', async () => {
  const nav = await loadNavigation();
  assert.equal(nav.viewLabel(8), 'Home');
  assert.equal(nav.viewLabel(0), 'Spinner');
  assert.equal(nav.viewLabel(1), 'Takeaway');
  assert.equal(nav.viewLabel(3), 'Tonight');
  assert.equal(nav.viewLabel(7), 'More');
  assert.equal(nav.viewLabel(10), 'Occasions');
  assert.equal(nav.viewLabel(999), 'Home');
});
