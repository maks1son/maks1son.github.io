import test from 'node:test';
import assert from 'node:assert/strict';
import { sameControl } from '../src/map/motion-focus.js';

const button = (textContent, dataset = {}) => ({ tagName:'BUTTON', textContent, dataset });
const input = (type, name, value, dataset = {}) => ({ tagName:'INPUT', type, name, value, dataset });

test('map focus follows the same record even with duplicate captions or punctuation in an id', () => {
  const prior = button('Один адрес', { mapPoint:'дом "А":12/6 [1]' });
  assert.equal(sameControl(prior, button('Новая цена', prior.dataset)), true);
  assert.equal(sameControl(prior, button('Один адрес', { mapPoint:'b' })), false);
  assert.equal(sameControl(prior, button('Один адрес')), false);
  assert.equal(sameControl(button('Один адрес'), prior), false);
});

test('map focus follows a preset or named field but not a disabled or different action', () => {
  const prior = button('300 м');
  assert.equal(sameControl(prior, button('300 м')), true);
  assert.equal(sameControl(prior, button('500 м')), false);
  assert.equal(sameControl(prior, { ...prior, disabled:true }), false);
  assert.equal(sameControl(input('number','radius','300'), input('number','radius','500')), true);
  assert.equal(sameControl(input('number','radius','300'), input('number','latitude','300')), false);
  assert.equal(sameControl(button('', { pmAction:'filters' }), button('', { pmAction:'layers' })), false);
});

test('map focus preserves radio value and analogue toggle identity', () => {
  const prior = input('radio', 'Анализ', 'price');
  assert.equal(sameControl(prior, input('radio','Анализ','density')), false);
  assert.equal(sameControl(prior, input('radio','Анализ','price')), true);
  const a = input('checkbox', '', 'on', { mapToggle:'a' });
  assert.equal(sameControl(a, input('checkbox', '', 'on', { mapToggle:'b' })), false);
  assert.equal(sameControl(a, { ...a, checked:true }), true);
});
