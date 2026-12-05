import test from 'node:test';
import assert from 'node:assert/strict';
import { mealPassesRestrictions, mentions, mentionsAny, termForms } from './avoid';
import { INITIAL_MEALS } from '../data/initialData';

test('plural avoid terms also catch the singular ingredient', () => {
  assert.ok(mentions('Chestnut mushroom, sliced', 'mushrooms'));
  assert.ok(mentions('King prawn', 'prawns'));
  assert.ok(mentions('Plum tomato', 'tomatoes'));
  assert.ok(mentions('Cherry', 'cherries'));
  assert.ok(mentions('Wild mushrooms', 'mushroom'));
});

test('unrelated ingredients are left alone, and blanks never match', () => {
  assert.ok(!mentions('Mustard', 'mushrooms'));
  assert.ok(!mentions('Glass noodles', 'ss'));
  assert.deepEqual(termForms(' '), []);
  assert.ok(!mentionsAny(['Rice'], ['', ' ']));
});

test('any of several texts and terms', () => {
  assert.ok(mentionsAny(['Pad Thai', 'noodles', 'King Prawns'], ['mushrooms', 'prawns']));
  assert.ok(!mentionsAny(['Pad Thai', 'noodles'], ['mushrooms', 'prawns']));
});

test('mealPassesRestrictions hides matching dishes from the 12 seed recipes for per-person dislikes', () => {
  assert.equal(INITIAL_MEALS.length, 12);
  const noMushroomsOrSalmon = INITIAL_MEALS.filter((m) => mealPassesRestrictions(m, ['mushrooms', 'salmon']));
  assert.ok(!noMushroomsOrSalmon.some((m) => /mushroom/i.test(m.title)));
  assert.ok(!noMushroomsOrSalmon.some((m) => /salmon/i.test(m.title)));
  assert.ok(noMushroomsOrSalmon.some((m) => m.title === 'Rigatoni Arrabbiata'));
});
