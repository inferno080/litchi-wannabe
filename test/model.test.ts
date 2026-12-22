import { beforeEach, describe, expect, it } from 'vitest';
import { cleanClientId, toBatchUpdate } from '../src/backend/google';
import { parseMonth } from '../src/model/parse';
import { planAdd, planEdit, saveEntry, suggestCashback } from '../src/model/save';
import { headline, runningTotal, sum } from '../src/model/stats';
import { folderId, groupByYear, roleCanEdit } from '../src/model/tracker';
import type { Backend, Month } from '../src/model/types';
import { evaluateArithmetic, isoToSerial, serialToIso } from '../src/model/values';
import { createFakeBackend } from './fake-backend';

let backend: Backend;
let month: Month;
beforeEach(async () => {
  backend = createFakeBackend();
  month = parseMonth(await backend.load('fake'));
});
const draft = { date: '2026-12-22', category: 'Dining', amount: '12.50' };

describe('values', () => {
  it('converts Sheets dates both ways', () => {
    expect(isoToSerial('2026-11-24')).toBe(46350);
    expect(serialToIso(46350)).toBe('2026-11-24');
    expect(() => isoToSerial('2026-02-30')).toThrow();
  });
  it('evaluates arithmetic and nothing else', () => {
    expect(evaluateArithmetic('35.54-10.99-(8.99+4.99)')).toBeCloseTo(10.57);
    expect(evaluateArithmetic('+0.1+39.17')).toBeCloseTo(39.27);
    expect(evaluateArithmetic('21.4*2/4')).toBeCloseTo(10.7);
    for (const bad of ['', '5+', '1.2.3', 'A1+2', 'SUM(1)', '1/0', '(1', '2 3', '1e5']) {
      expect(evaluateArithmetic(bad), bad).toBeNull();
    }
  });
});

describe('client id', () => {
  it('drops stray whitespace, so a successful sign-in is not ignored', () => {
    expect(cleanClientId('123-abc.apps.googleusercontent.com\n')).toBe('123-abc.apps.googleusercontent.com');
    expect(cleanClientId(' \n')).toBeUndefined();
    expect(cleanClientId(undefined)).toBeUndefined();
  });
});

describe('tracker folder', () => {
  it('sorts years and months newest first', () => {
    const file = (name: string, year: string) => ({ id: name + year, name, year, canEdit: true });
    const groups = groupByYear([
      file('August', '2026'), file('December_copy', '2026'), file('Notes', '2026'),
      file('December', '2026'), file('January', '2027'), file('Loose', ''),
    ]);
    expect(groups.map((g) => [g.year, ...g.sheets.map((s) => s.name)])).toEqual([
      ['2027', 'January'],
      ['2026', 'December', 'December_copy', 'August', 'Notes'],
      ['', 'Loose'],
    ]);
  });
  it('treats only a definite reader as view-only', () => {
    expect(['owner', 'writer', 'reader', undefined].map(roleCanEdit)).toEqual([true, true, false, true]);
  });
  it('reads a folder link or id', () => {
    expect(folderId('https://drive.google.com/drive/u/0/folders/abc_DEF-12345?usp=sharing')).toBe('abc_DEF-12345');
    expect(folderId(' abc_DEF-12345 ')).toBe('abc_DEF-12345');
    expect(folderId("x' in parents or 'y")).toBeNull();
    expect(folderId(undefined)).toBeNull();
  });
});

describe('reading', () => {
  it('finds columns by heading when they move', async () => {
    const workbook = await backend.load('fake');
    for (const row of workbook.tabs[1].cells) row.reverse();
    expect(sum(parseMonth(workbook).incomes!.entries)).toBeCloseTo(sum(month.incomes!.entries));
  });
  it('ignores unused rows that only hold default values', async () => {
    const workbook = await backend.load('fake');
    const row: (typeof workbook.tabs)[0]['cells'][0] = [];
    row[5] = { entered: { stringValue: 'Store Card' }, effective: { stringValue: 'Store Card' } };
    row[7] = { entered: { stringValue: 'Yes' }, effective: { stringValue: 'Yes' } };
    workbook.tabs[0].cells[40] = row;
    for (let r = 0; r < 40; r++) workbook.tabs[0].cells[r] ??= [];
    const next = parseMonth(workbook);
    expect(next.expenses.entries).toHaveLength(month.expenses.entries.length);
    expect(planAdd(next, 'expense', draft)[0].row).toBe(15);
  });
  it('reads the figures the sheet calculates', () => {
    const { spend, balance, cashback, rate, rest } = headline(month);
    expect(spend?.value).toBeCloseTo(sum(month.expenses.entries));
    expect(balance?.label).toContain('owes');
    expect([cashback, rate].every(Boolean)).toBe(true);
    expect(rest).toEqual([]);
  });
  it('explains a missing tab or heading', async () => {
    const workbook = await backend.load('fake');
    workbook.tabs[0].cells[0][4] = {};
    expect(() => parseMonth(workbook)).toThrow(/no amount heading/);
    expect(() => parseMonth({ ...workbook, tabs: [] })).toThrow(/no Expenses tab/);
  });
  it('builds a running total with no missing days', () => {
    const points = runningTotal(month.expenses.entries);
    expect(points).toHaveLength(27);
    expect(points.at(-1)!.y).toBeCloseTo(sum(month.expenses.entries));
  });
});

describe('saving', () => {
  it('adds an entry below the last one and touches only its cells', async () => {
    const before = await backend.load('fake');
    const next = await saveEntry(backend, 'fake', { kind: 'expense', draft });
    expect(next.expenses.entries.at(-1)).toMatchObject({ row: 15, amount: 12.5, category: 'Dining', date: '2026-12-22' });
    expect(next.workbook.tabs[0].cells.slice(0, 15).map((r) => r.slice(0, 9))).toEqual(
      before.tabs[0].cells.slice(0, 15).map((r) => r.slice(0, 9)),
    );
  });
  it('does not overwrite a row someone else added after the last load', async () => {
    await saveEntry(backend, 'fake', { kind: 'expense', draft });
    const next = await saveEntry(backend, 'fake', { kind: 'expense', draft: { ...draft, amount: '1' } });
    expect(next.expenses.entries.slice(-2).map((e) => e.amount)).toEqual([12.5, 1]);
  });
  it('stores a sum as arithmetic, and text starting with = as text', () => {
    const writes = planAdd(month, 'expense', { ...draft, amount: '6.28+4.28', comments: '=IMPORTXML("x")' });
    const values = writes.map((w) => w.value);
    expect(values).toContainEqual({ formulaValue: '=6.28+4.28' });
    expect(values).toContainEqual({ stringValue: '=IMPORTXML("x")' });
    expect(() => planAdd(month, 'expense', { ...draft, amount: '=A1' })).toThrow(/Enter an amount/);
  });
  it('refuses to write over a formula, including cells a formula fills', async () => {
    const sumRow = month.expenses.entries[0];
    expect(sumRow.locked).toEqual(['amount']);
    expect(() => planEdit(month, sumRow, { amount: '1' })).toThrow(/formula/);
    expect(planEdit(month, sumRow, { comments: 'ok' })).toHaveLength(1);

    const workbook = await backend.load('fake');
    workbook.tabs[0].cells[15] = [];
    workbook.tabs[0].cells[15][6] = { effective: { numberValue: 0 } };
    expect(() => planAdd(parseMonth(workbook), 'expense', { ...draft, cashback: '5' })).toThrow(/formula/);
  });
  it('refuses an edit when the row changed in the meantime', async () => {
    const original = month.expenses.entries[2];
    await saveEntry(backend, 'fake', { original, draft: { amount: '1700' } });
    await expect(saveEntry(backend, 'fake', { original, draft: { comments: 'x' } })).rejects.toThrow(/changed in the sheet/);
  });
  it('clears a value without touching formatting', () => {
    const [write] = planEdit(month, month.expenses.entries[2], { comments: '' });
    const [request] = toBatchUpdate([write]).requests;
    expect(request.updateCells.fields).toBe('userEnteredValue');
    expect(request.updateCells.rows[0].values[0].userEnteredValue).toBeUndefined();
  });
  it('suggests the last cashback rate for the same card and category', () => {
    expect(suggestCashback(month.expenses, 'Travel Card', 'Travel')).toBe(0.05);
    expect(suggestCashback(month.expenses, 'Travel Card', 'Rent')).toBe(0.03);
    expect(suggestCashback(month.expenses, 'Unknown', 'Rent')).toBeNull();
  });
});
