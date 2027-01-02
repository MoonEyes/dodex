// Exécuter avec Node.js 24 : node --test scripts/keybinds-plus.test.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const { eventToAccelerator } = require('../src/lib/keybinds.ts');

const modifiers = [['ctrlKey', 'Ctrl'], ['altKey', 'Alt'], ['shiftKey', 'Shift'], ['metaKey', 'Super']];
for (let mask = 0; mask < 16; mask++) {
  const active = modifiers.filter((_, n) => mask & (1 << n));
  const keys = Object.fromEntries(active.map(([prop]) => [prop, true]));
  const prefix = active.map(([, label]) => label);
  for (const [code, location, token] of [
    ['Equal', 0, 'Plus'], ['NumpadAdd', 3, 'numadd'],
    ['', 3, 'numadd'], ['Unidentified', 3, 'numadd'],
    ['', 0, 'Plus'], ['Unidentified', 0, 'Plus'],
    ['Equal', 3, 'Plus'], ['NumpadAdd', 0, 'numadd'],
    [undefined, 3, 'numadd'], [undefined, 0, 'Plus'],
  ]) {
    test(`touche + (${code}, location ${location}), modificateurs ${mask}`, () => {
      const expected = mask ? [...prefix, token].join('+') : null;
      assert.equal(eventToAccelerator({ key: '+', code, location, ...keys }), expected);
    });
  }
}
for (const [key, flags, expected] of [
  ['a', {ctrlKey: true}, 'Ctrl+A'], ['=', {ctrlKey: true}, 'Ctrl+='],
  ['ArrowRight', {altKey: true}, 'Alt+Right'], [' ', {ctrlKey: true}, 'Ctrl+Space'],
  ['Enter', {metaKey: true}, 'Super+Return'], ['F1', {}, 'F1'], ['F24', {}, 'F24'],
  ['a', {}, null], ['Alt', {altKey: true}, null], ['+', {ctrlKey: true}, 'Ctrl+Plus'],
]) test(`contrôle ${key}: ${expected}`, () => assert.equal(eventToAccelerator({key, ...flags}), expected));

for (const [key, flags, expected] of [
  ['1', {code: 'Numpad1', location: 3, ctrlKey: true}, 'Ctrl+1'],
  ['-', {code: 'NumpadSubtract', location: 3, shiftKey: true}, 'Shift+-'],
  ['=', {code: 'NumpadAdd', location: 3, ctrlKey: true}, 'Ctrl+='],
  ['Dead', {code: '', location: 3, ctrlKey: true}, null],
  ['Enter', {code: 'NumpadEnter', location: 3, ctrlKey: true}, 'Ctrl+Return'],
  ['+', {code: 'Digit1', location: 3, ctrlKey: true}, 'Ctrl+Plus'],
  ['Escape', {metaKey: true}, 'Super+Esc'],
  ['Backspace', {altKey: true, ctrlKey: true}, 'Ctrl+Alt+Backspace'],
]) test(`touche distincte ${key}: ${expected}`, () => assert.equal(eventToAccelerator({key, ...flags}), expected));
