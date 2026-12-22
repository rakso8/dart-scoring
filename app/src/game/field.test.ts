import { expect, test } from 'vitest';
import { fieldValue, isDouble, isField } from './index.ts';

test('fields are worth what the board says', () => {
  expect(fieldValue('S20')).toBe(20);
  expect(fieldValue('D20')).toBe(40);
  expect(fieldValue('T20')).toBe(60);
  expect(fieldValue('T7')).toBe(21);
  expect(fieldValue('25')).toBe(25);
  expect(fieldValue('BULL')).toBe(50);
  expect(fieldValue('MISS')).toBe(0);
});

test('only the double ring and the inner bull are doubles', () => {
  expect(isDouble('D1')).toBe(true);
  expect(isDouble('BULL')).toBe(true);
  expect(isDouble('25')).toBe(false);
  expect(isDouble('S20')).toBe(false);
  expect(isDouble('T20')).toBe(false);
  expect(isDouble('MISS')).toBe(false);
});

test('unknown fields are rejected', () => {
  for (const ok of ['S1', 'D10', 'T20', '25', 'BULL', 'MISS']) expect(isField(ok)).toBe(true);
  for (const bad of ['S0', 'S21', 'T25', 'D50', '20', 'bull', '', 20, null, undefined]) {
    expect(isField(bad)).toBe(false);
  }
});
