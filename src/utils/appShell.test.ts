import test from 'node:test';
import assert from 'node:assert/strict';

const loadShell = async (): Promise<any> => import('./appShell').catch(() => ({}));

test('Home removes duplicate banners, bottom navigation and the desktop companion', async () => {
  const shell = await loadShell();
  assert.equal(shell.isHomeView(8), true);
  assert.equal(shell.showGlobalStatusChrome(8), false);
  assert.equal(shell.showBottomNavigation(8), false);
  assert.equal(shell.showTonightPanel(8), false);
  assert.equal(shell.showGlobalStatusChrome(0), true);
  assert.equal(shell.showBottomNavigation(3), true);
  assert.equal(shell.showTonightPanel(5), true);
});

test('Home, Spinner and Vote share the Home tab without changing other tab ownership', async () => {
  const shell = await loadShell();
  assert.equal(shell.TAB_OF_VIEW[8], 'home');
  assert.equal(shell.TAB_OF_VIEW[0], 'home');
  assert.equal(shell.TAB_OF_VIEW[3], 'home');
  assert.equal(shell.TAB_OF_VIEW[5], 'recipes');
  assert.equal(shell.TAB_OF_VIEW[6], 'shopping');
  assert.equal(shell.TAB_OF_VIEW[2], 'fridge');
  assert.equal(shell.TAB_OF_VIEW[1], 'more');
  assert.equal(shell.TAB_OF_VIEW[4], 'more');
  assert.equal(shell.TAB_OF_VIEW[7], 'more');
});

test('the Home tab always returns to the photographic root view', async () => {
  const shell = await loadShell();
  assert.equal(shell.HOME_TAB_DESTINATION, 8);
});
