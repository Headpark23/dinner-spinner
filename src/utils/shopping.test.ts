import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShoppingOp, recipeShoppingItems } from './shopping.js';

test('recipe shopping inputs carry the scaled quantity and unit for the selected servings', () => {
  assert.deepEqual(recipeShoppingItems('meal_8', ['Bell Peppers', 'Microwave Rice'], 2), [
    { name: 'Bell Peppers', quantity: '1½' },
    { name: 'Microwave Rice', quantity: '125g' },
  ]);
});

test('shopping add keeps quantity and prevents a second unchecked entry for the same ingredient', () => {
  const first = applyShoppingOp([], {
    type: 'add',
    item: { id: 'pepper-1', name: 'Bell Peppers', quantity: '1½', forMeal: 'Fajita Bowls' },
  });
  const repeated = applyShoppingOp(first, {
    type: 'add',
    item: { id: 'pepper-2', name: 'Bell Peppers', quantity: '1½', forMeal: 'Fajita Bowls' },
  });

  assert.equal(repeated.length, 1);
  assert.equal(repeated[0].quantity, '1½');
});
