import type { Cell, Entry, Field, Kind, Month, SummaryItem, Tab, Table, Workbook } from './types';
import { FIELDS } from './types';
import { cellText, serialToIso } from './values';

/** Columns are found by heading, so they can move between months. */
const HEADINGS: Record<Field, RegExp> = {
  date: /^date$/,
  category: /^category$/,
  spentBy: /^spent by$/,
  spentFor: /^spent for$/,
  amount: /^amount$/,
  account: /^account$/,
  cashback: /^cash ?back( earned)?$/,
  autoSplit: /^auto[- ]?split$/,
  comments: /^(comments?|notes?)$/,
};

/** A row counts as an entry when one of these is filled in. The sheet leaves
 *  default accounts and "Yes" splits on unused rows, so those don't count. */
const CONTENT_FIELDS: Field[] = ['date', 'category', 'spentBy', 'spentFor', 'amount', 'comments'];

export class LayoutError extends Error {}

const isBlank = (cell: Cell | undefined) => cell?.entered === undefined && cellText(cell) === '';

function findColumns(tab: Tab): Partial<Record<Field, number>> {
  const columns: Partial<Record<Field, number>> = {};
  (tab.cells[0] ?? []).forEach((cell, col) => {
    const heading = cellText(cell).replace(/\(.*?\)/g, '').trim().toLowerCase();
    const field = FIELDS.find((f) => HEADINGS[f].test(heading));
    if (field && columns[field] === undefined) columns[field] = col;
  });
  return columns;
}

/** The dropdown used by most rows, so one odd row can't set the choices. */
function columnOptions(tab: Tab, col: number, entries: Entry[], field: Field): string[] {
  const counts = new Map<string, { options: string[]; count: number }>();
  for (const row of tab.cells.slice(1)) {
    const options = row[col]?.options;
    if (!options?.length) continue;
    const key = options.join('\n');
    const seen = counts.get(key);
    if (seen) seen.count++;
    else counts.set(key, { options, count: 1 });
  }
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  const values = best?.options ?? entries.map((e) => String(e[field] ?? ''));
  return [...new Set(values.filter(Boolean))];
}

function parseTable(tab: Tab, kind: Kind): Table {
  const columns = findColumns(tab);
  const missing = (['date', 'category', 'amount'] as const).filter((f) => columns[f] === undefined);
  if (missing.length) {
    throw new LayoutError(
      `The "${tab.title}" tab has no ${missing.join(' or ')} heading in its first row, so the app can't read it.`,
    );
  }

  const entries: Entry[] = [];
  for (let row = 1; row < tab.cells.length; row++) {
    const at = (field: Field): Cell | undefined => {
      const col = columns[field];
      return col === undefined ? undefined : tab.cells[row]?.[col];
    };
    if (CONTENT_FIELDS.every((field) => isBlank(at(field)))) continue;

    const date = at('date')?.effective?.numberValue;
    const formula = at('amount')?.entered?.formulaValue;
    entries.push({
      kind,
      row,
      date: date === undefined ? '' : serialToIso(date),
      category: cellText(at('category')),
      spentBy: cellText(at('spentBy')),
      spentFor: cellText(at('spentFor')),
      amount: at('amount')?.effective?.numberValue ?? 0,
      account: cellText(at('account')),
      cashback: at('cashback')?.effective?.numberValue ?? null,
      autoSplit: cellText(at('autoSplit')),
      comments: cellText(at('comments')),
      locked: FIELDS.filter((field) => isCalculated(at(field))),
      amountFormula: formula?.replace(/^=\s*/, ''),
    });
  }

  const options: Table['options'] = {};
  for (const field of ['category', 'spentBy', 'spentFor', 'account', 'autoSplit'] as const) {
    const col = columns[field];
    if (col !== undefined) options[field] = columnOptions(tab, col, entries, field);
  }
  return { kind, tab, columns, entries, options };
}

/** True for a formula, and for a cell filled in by a formula elsewhere. */
export function isCalculated(cell: Cell | undefined): boolean {
  if (!cell) return false;
  if (cell.entered) return cell.entered.formulaValue !== undefined;
  return cell.effective !== undefined;
}

/** Reads every "label, value" pair to the right of the table. */
function parseSummary(table: Table): SummaryItem[] {
  const firstCol = Math.max(...Object.values(table.columns)) + 1;
  const items: SummaryItem[] = [];
  for (const row of table.tab.cells) {
    for (let col = firstCol; col + 1 < row.length; col++) {
      const label = row[col]?.effective?.stringValue?.trim();
      const next = row[col + 1];
      const value = next?.effective?.numberValue ?? next?.effective?.stringValue;
      if (!label || value === undefined || value === '') continue;
      items.push({ label, value, formatted: next?.formatted ?? String(value) });
      col++;
    }
  }
  return items;
}

export function parseMonth(workbook: Workbook): Month {
  const find = (name: RegExp) => workbook.tabs.find((tab) => name.test(tab.title.trim()));
  const expensesTab = find(/^expenses?$/i);
  if (!expensesTab) {
    throw new LayoutError(`"${workbook.title}" has no Expenses tab. Pick one of your monthly sheets.`);
  }
  const incomesTab = find(/^incomes?$/i);
  const expenses = parseTable(expensesTab, 'expense');
  return {
    workbook,
    expenses,
    incomes: incomesTab ? parseTable(incomesTab, 'income') : null,
    summary: parseSummary(expenses),
  };
}
