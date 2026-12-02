import test from 'node:test';
import assert from 'node:assert/strict';

const load = async () => {
  const actions = await import('./homeActions').catch(() => ({} as any));
  const icon = await import('../FruitMachineIcon').catch(() => ({} as any));
  return { actions, icon };
};

test('Home offers the eight approved destinations once, in the Spin-first hierarchy', async () => {
  const { actions } = await load();
  const list = actions.HOME_ACTIONS ?? [];
  assert.deepEqual(
    list.map((action: any) => action.key),
    ['spin', 'vote', 'ai-chef', 'recipes', 'shopping', 'pantry', 'takeaway', 'recipe-boxes']
  );
  assert.equal(new Set(list.map((action: any) => action.key)).size, 8);
  assert.deepEqual(
    list.map((action: any) => action.destination),
    [0, 3, 'ai-chef', 5, 6, 2, 1, 'recipe-boxes']
  );
});

test('every Home destination uses its approved local food photograph', async () => {
  const { actions } = await load();
  assert.deepEqual(
    (actions.HOME_ACTIONS ?? []).map((action: any) => action.photo),
    [
      '/photos/w_veg_couscous.webp',
      '/photos/w_chicken_fajitas.webp',
      '/photos/w_beef_wellington.webp',
      '/photos/w_shakshuka.webp',
      '/photos/w_biryani.webp',
      '/photos/w_chana_masala.webp',
      '/photos/w_smash_burger.webp',
      '/photos/w_banh_mi.webp',
    ]
  );
});

test('Spin uses the purpose-built pub fruit-machine icon', async () => {
  const { actions, icon } = await load();
  assert.equal(actions.HOME_ACTIONS?.[0]?.icon, icon.FruitMachineIcon);
  assert.equal(typeof icon.FruitMachineIcon, 'function');
});
