import test from 'node:test';
import assert from 'node:assert/strict';

const loadShell = async (): Promise<any> => import('./appShell').catch(() => ({}));

test('Home hides duplicate banners and desktop companion while keeping bottom navigation persistent', async () => {
  const shell = await loadShell();
  assert.equal(shell.isHomeView(8), true);
  assert.equal(shell.showGlobalStatusChrome(8), false);
  assert.equal(shell.showBottomNavigation(8), true);
  assert.equal(shell.showTonightPanel(8), false);
  assert.equal(shell.showGlobalStatusChrome(0), true);
  assert.equal(shell.showBottomNavigation(3), true);
  assert.equal(shell.showTonightPanel(5), true);
});

test('Spinner and Vote share the dedicated Tonight tab while Home stays distinct', async () => {
  const shell = await loadShell();
  assert.equal(shell.TAB_OF_VIEW[8], 'home');
  assert.equal(shell.TAB_OF_VIEW[0], 'tonight');
  assert.equal(shell.TAB_OF_VIEW[3], 'tonight');
  assert.equal(shell.TAB_OF_VIEW[5], 'recipes');
  assert.equal(shell.TAB_OF_VIEW[6], 'shopping');
  assert.equal(shell.TAB_OF_VIEW[2], 'fridge');
  assert.equal(shell.TAB_OF_VIEW[1], 'more');
  assert.equal(shell.TAB_OF_VIEW[4], 'more');
  assert.equal(shell.TAB_OF_VIEW[7], 'more');
});

test('Tonight tab routes to Vote/Cook when a meal is in play and Spinner otherwise', async () => {
  const shell = await loadShell();
  assert.equal(shell.HOME_TAB_DESTINATION, 8);
  assert.equal(shell.tonightTabDestination(false), 0);
  assert.equal(shell.tonightTabDestination(true), 3);
});

test('Bottom navigation exposes Home and covers every tab referenced by TAB_OF_VIEW', async () => {
  const shell = await loadShell();
  assert.equal(shell.NAV_TAB_KEYS[0], 'home');
  assert.ok(shell.NAV_TAB_KEYS.includes('tonight'));
  for (const tab of Object.values(shell.TAB_OF_VIEW)) {
    assert.ok(shell.NAV_TAB_KEYS.includes(tab), `missing nav tab ${tab}`);
  }
});
