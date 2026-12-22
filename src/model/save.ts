import { isCalculated, parseMonth, tableOf } from './parse';
import type { Backend, CellValue, CellWrite, Draft, Entry, Field, Kind, Month, Table } from './types';
import { evaluateArithmetic, isPlainNumber, isoToSerial } from './values';

export class SaveError extends Error {}

function toCellValue(field: Field, text: string): CellValue {
  const trimmed = text.trim();
  if (field === 'date') return { numberValue: isoToSerial(trimmed) };
  if (field === 'amount') {
    if (isPlainNumber(trimmed)) return { numberValue: Number(trimmed) };
    if (evaluateArithmetic(trimmed) === null) {
      throw new SaveError('Enter an amount, such as 12.50 or 6.28+4.28.');
    }
    // Sums are stored the way they are typed by hand in the sheet: =6.28+4.28
    return { formulaValue: `=${trimmed}` };
  }
  if (field === 'cashback') {
    if (trimmed === '') return {};
    if (!isPlainNumber(trimmed)) throw new SaveError('Enter cashback as a percentage, such as 1.5.');
    return { numberValue: Number((Number(trimmed) / 100).toFixed(6)) };
  }
  // A literal string, so text that starts with "=" stays text.
  return trimmed === '' ? {} : { stringValue: trimmed };
}

function tableFor(month: Month, kind: Kind): Table {
  const table = tableOf(month, kind);
  if (!table) throw new SaveError(`This sheet has no ${kind === 'adhoc' ? 'Ad Hocs list' : 'Incomes tab'}.`);
  return table;
}

function planRow(table: Table, row: number, draft: Draft): CellWrite[] {
  if (row <= table.headerRow || row >= table.tab.rowCount) {
    throw new SaveError(`The ${table.tab.title} tab has no empty rows left. Add some in Google Sheets.`);
  }
  const writes: CellWrite[] = [];
  for (const [field, text] of Object.entries(draft) as [Field, string][]) {
    const col = table.columns[field];
    if (col === undefined) continue;
    const cell = table.tab.cells[row]?.[col];
    if (isCalculated(cell)) {
      throw new SaveError('That cell holds a formula, so the app left it alone. Edit it in Google Sheets.');
    }
    const write: CellWrite = { sheetId: table.tab.sheetId, row, col, value: toCellValue(field, text) };
    if (field === 'date' && cell?.numberFormat?.type !== 'DATE') {
      const like = table.entries.map((e) => table.tab.cells[e.row]?.[col]?.numberFormat);
      write.numberFormat = like.findLast((f) => f?.type === 'DATE') ?? { type: 'DATE', pattern: 'yyyy-mm-dd' };
    }
    writes.push(write);
  }
  return writes;
}

/** Plans a new entry in the first free row under the existing ones. */
export function planAdd(month: Month, kind: Kind, draft: Draft): CellWrite[] {
  const table = tableFor(month, kind);
  if (table.columns.date !== undefined && !draft.date) throw new SaveError('Pick a date.');
  if (table.columns.category !== undefined && !draft.category) throw new SaveError('Pick a category.');
  if (!draft.amount?.trim()) throw new SaveError('Enter an amount.');
  const last = Math.max(table.headerRow, ...table.entries.map((e) => e.row));
  return planRow(table, last + 1, draft);
}

/** Plans an edit, refusing it if the row is no longer what the person was looking at. */
export function planEdit(month: Month, original: Entry, changes: Draft): CellWrite[] {
  const table = tableFor(month, original.kind);
  const current = table.entries.find((e) => e.row === original.row);
  if (!current || JSON.stringify(current) !== JSON.stringify(original)) {
    throw new SaveError('This entry changed in the sheet after you opened it. Close it and open it again.');
  }
  return planRow(table, original.row, changes);
}

/**
 * Saves against a fresh copy of the sheet, so rows added elsewhere since the
 * last load are never overwritten, then returns the recalculated month.
 */
export async function saveEntry(
  backend: Backend,
  id: string,
  change: { kind: Kind; draft: Draft } | { original: Entry; draft: Draft },
): Promise<Month> {
  const fresh = parseMonth(await backend.load(id));
  const writes =
    'original' in change
      ? planEdit(fresh, change.original, change.draft)
      : planAdd(fresh, change.kind, change.draft);
  if (writes.length) await backend.write(id, writes);
  return parseMonth(await backend.load(id));
}

/** The cashback rate last used for this account, preferring the same category. */
export function suggestCashback(table: Table, account: string, category: string): number | null {
  const sameAccount = table.entries.filter((e) => e.account === account && e.cashback !== null);
  const match = sameAccount.findLast((e) => e.category === category) ?? sameAccount.at(-1);
  return match?.cashback ?? null;
}

