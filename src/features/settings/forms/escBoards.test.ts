/* oxlint-disable no-magic-numbers -- ESC and board numbers are the data under test. */
import { expect, it } from 'vitest';

import type { EscBoard, EscImage, EscScan } from '@/stores/escScan';

import { canSeparate, escRows, formatEscs, toSelection, type EscRow } from './escBoards';

const image = (board: string, tested = false, layout = 'am32:27648'): EscImage => ({
  id: `am32/${board}`,
  board,
  name: null,
  tested,
  layout,
});
const AM60 = image('AM60', true);
const F60 = image('F60');
const SPEEDY = image('SPEEDY');
const LARGE = image('LARGE', false, 'am32:59392');

const esc = (number: number, fields: Partial<EscBoard> = {}): EscBoard => ({
  esc: number,
  state: 'detected',
  engine: 'am32',
  board: 'AM60',
  layout: AM60.layout,
  image: AM60.id,
  chosenByHand: false,
  interrupted: false,
  ...fields,
});
const unnamed = { state: 'notDetected', board: null, image: null } as const;
const absent = { ...unnamed, state: 'absent', engine: null, layout: null } as const;

const scanOf = (...overrides: Partial<EscBoard>[]): EscScan => ({
  version: '3.0.0',
  escs: Array.from({ length: 8 }, (_unused, index) => esc(index + 1, overrides[index])),
  images: [F60, SPEEDY, AM60, LARGE],
});

const rowAt = (scan: EscScan, index: number): EscRow => {
  const row = escRows(scan, {})[index];
  if (!row) {
    throw new Error(`Missing row ${index}`);
  }
  return row;
};

it('shows one row for each group of four and selects tested ones', () => {
  const scan = scanOf();
  const rows = escRows(scan, {});
  expect(rows.map((row) => [row.escs, row.selected, row.options])).toEqual([
    [[1, 2, 3, 4], true, []],
    [[5, 6, 7, 8], true, []],
  ]);
  expect(toSelection(scan, {})).toEqual({
    images: Array.from({ length: 8 }, () => AM60.id),
    reported: Array.from({ length: 8 }, () => AM60.board),
    chosenByHand: [],
  });
});

it('lets the operator name a board that did not name itself', () => {
  const scan = scanOf({}, {}, {}, {}, unnamed, unnamed, unnamed, unnamed);
  const second = rowAt(scan, 1);
  expect(second).toMatchObject({ selected: false, image: null });
  // Only firmware for the same chip, tested boards first.
  expect(second.options).toEqual([AM60, F60, SPEEDY]);

  const choices = { [second.key]: { image: F60.id, selected: true } };
  expect(toSelection(scan, choices)).toEqual({
    images: [AM60.id, AM60.id, AM60.id, AM60.id, F60.id, F60.id, F60.id, F60.id],
    reported: ['AM60', 'AM60', 'AM60', 'AM60', null, null, null, null],
    chosenByHand: [5, 6, 7, 8],
  });
});

it('suggests what the rest of the same board is', () => {
  const speedy = { board: SPEEDY.board, image: SPEEDY.id };
  const scan = scanOf(speedy, speedy, unnamed, speedy);
  expect(escRows(scan, {}).map((row) => row.escs)).toEqual([[1, 2, 4], [3], [5, 6, 7, 8]]);
  expect(rowAt(scan, 1).options[0]).toEqual(SPEEDY);
});

it('lets a wrong choice be corrected, but not a board that named itself', () => {
  const chosen = { board: F60.board, image: F60.id, chosenByHand: true };
  const scan = scanOf(chosen, chosen, chosen, chosen);
  const first = rowAt(scan, 0);
  expect(first).toMatchObject({ chosenByHand: true, unverified: false, selected: false });
  expect(first.options).toHaveLength(3);
  expect(rowAt(scan, 1).options).toEqual([]);
  const choices = { [first.key]: { image: AM60.id, selected: true } };
  expect(toSelection(scan, choices).chosenByHand).toEqual([1, 2, 3, 4]);
});

it('never selects ESCs that cannot be flashed', () => {
  const unsupported = { ...absent, state: 'unsupported' } as const;
  const scan = scanOf(absent, absent, absent, absent, unsupported);
  const rows = escRows(scan, {});
  expect(rows.map((row) => [row.state, row.selected, row.options.length])).toEqual([
    ['absent', false, 0],
    ['unsupported', false, 0],
    ['detected', true, 0],
  ]);
  expect(toSelection(scan, {}).images.slice(0, 5)).toEqual([null, null, null, null, null]);
});

it('gives separated ESCs their own firmware, starting from what their row had', () => {
  const scan = scanOf({}, {}, {}, {}, unnamed, unnamed, unnamed, unnamed);
  const { key } = rowAt(scan, 1);
  const separated = { [key]: { image: F60.id, selected: true, separate: true } };
  const rows = escRows(scan, separated);
  expect(rows.map((row) => row.escs)).toEqual([[1, 2, 3, 4], [5], [6], [7], [8]]);
  expect(rows.map((row) => canSeparate(row))).toEqual([true, false, false, false, false]);

  const [, fifth, sixth] = rows.map((row) => row.key);
  const choices = {
    ...separated,
    [String(fifth)]: { image: SPEEDY.id },
    [String(sixth)]: { selected: false },
  };
  expect(toSelection(scan, choices)).toMatchObject({
    images: [AM60.id, AM60.id, AM60.id, AM60.id, SPEEDY.id, null, F60.id, F60.id],
    chosenByHand: [5, 7, 8],
  });
});

it('formats ESC numbers', () => {
  expect(formatEscs([1, 2, 3, 4])).toBe('1–4');
  expect(formatEscs([1, 2, 4])).toBe('1, 2, 4');
  expect(formatEscs([5, 6])).toBe('5, 6');
  expect(formatEscs([7])).toBe('7');
});
