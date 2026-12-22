import type { Backend, Cell, CellValue, Tab, Workbook } from '../src/model/types';
import { evaluateArithmetic, isoToSerial } from '../src/model/values';

/** Invented data in the same layout as a monthly sheet, held in memory. */
const CATEGORIES = ['Grocery', 'Dining', 'Rent', 'Transit', 'Travel', 'Health', 'Streaming', 'Utilities', 'Shopping', 'Miscellaneous'];
const PEOPLE = ['Sam', 'Alex', 'Both', 'Group'];
const ACCOUNTS = ['Checking (A)', 'Checking (S)', 'Everyday Card', 'Travel Card', 'Store Card'];
const SPLIT = ['No', 'Yes'];
const INCOME_CATEGORIES = ['Salary (A)', 'Salary (S)', 'Refund', 'Rewards'];

type Row = [string, string, string, string, number | string, string, number, string, string];
const EXPENSES: Row[] = [
  ['2026-11-25', 'Grocery', 'Alex', 'Both', '=41.2+18.65', 'Everyday Card', 0.05, 'Yes', 'Market and bakery'],
  ['2026-11-26', 'Streaming', 'Sam', 'Both', 14.99, 'Everyday Card', 0.015, 'Yes', 'Films'],
  ['2026-11-28', 'Rent', 'Alex', 'Both', 1650, 'Checking (A)', 0, 'Yes', 'December rent'],
  ['2026-11-29', 'Shopping', 'Alex', 'Sam', 84.5, 'Store Card', 0.05, 'Yes', 'Winter gloves and scarf'],
  ['2026-12-01', 'Transit', 'Sam', 'Sam', 27.5, 'Travel Card', 0.03, 'Yes', 'Bus pass'],
  ['2026-12-03', 'Grocery', 'Sam', 'Both', 92.18, 'Everyday Card', 0.05, 'Yes', 'Weekly shop'],
  ['2026-12-05', 'Dining', 'Alex', 'Both', '=61.4+12', 'Travel Card', 0.03, 'Yes', 'Noodle bar'],
  ['2026-12-06', 'Health', 'Alex', 'Alex', 55, 'Everyday Card', 0.015, 'Yes', 'Climbing gym'],
  ['2026-12-09', 'Utilities', 'Sam', 'Both', 118.32, 'Checking (S)', 0, 'Yes', 'Electricity'],
  ['2026-12-12', 'Travel', 'Alex', 'Both', 312.4, 'Travel Card', 0.05, 'Yes', 'Train tickets'],
  ['2026-12-14', 'Dining', 'Alex', 'Group', 146, 'Travel Card', 0.03, 'No', 'Birthday dinner'],
  ['2026-12-16', 'Grocery', 'Alex', 'Both', 73.06, 'Everyday Card', 0.05, 'Yes', 'Weekly shop'],
  ['2026-12-19', 'Shopping', 'Sam', 'Alex', 64, 'Store Card', 0.05, 'Yes', 'Gift'],
  ['2026-12-21', 'Miscellaneous', 'Alex', 'Alex', 23, 'Everyday Card', 0.015, 'Yes', 'Haircut'],
];
const INCOMES: [string, string, number, string, string][] = [
  ['2026-11-27', 'Salary (A)', 2400, 'Checking (A)', 'Pay'],
  ['2026-12-04', 'Salary (S)', 2550, 'Checking (S)', 'Pay'],
  ['2026-12-11', 'Salary (A)', 2400, 'Checking (A)', 'Pay'],
  ['2026-12-15', 'Rewards', 38.2, 'Checking (S)', 'Card rewards'],
];

const evaluate = (value: CellValue): CellValue =>
  value.formulaValue === undefined
    ? value
    : { numberValue: evaluateArithmetic(value.formulaValue.slice(1)) ?? 0 };

function cell(value: string | number, options?: string[]): Cell {
  if (value === '') return { options };
  const entered: CellValue =
    typeof value === 'number'
      ? { numberValue: value }
      : value.startsWith('=')
        ? { formulaValue: value }
        : { stringValue: value };
  return { entered, effective: evaluate(entered), options };
}
const dateCell = (iso: string): Cell => ({
  ...cell(iso ? isoToSerial(iso) : ''),
  numberFormat: { type: 'DATE', pattern: 'dd/mm/yyyy' },
});

const CARRY_BASE = 100;
const ADHOCS: [number | string, string][] = [[40, 'Concert tickets'], [-15, 'Cash back from Sam']];

function build(adhocs: boolean): Workbook {
  const head = (names: string[]) => names.map((name) => cell(name));
  const expenseRow = (r: Row) => [
    dateCell(r[0]), cell(r[1], CATEGORIES), cell(r[2], PEOPLE), cell(r[3], PEOPLE), cell(r[4]),
    cell(r[5], ACCOUNTS), cell(r[6]), cell(r[7], SPLIT), cell(r[8]),
  ];
  const expenses: Tab = {
    sheetId: 0,
    title: 'Expenses',
    rowCount: 200,
    cells: [
      head(['Date', 'Category', 'Spent By', 'Spent For', 'Amount (in USD)', 'Account', 'CashBack Earned', 'Auto-Split', 'Comments']),
      ...EXPENSES.map(expenseRow),
    ],
  };
  const incomes: Tab = {
    sheetId: 1,
    title: 'Incomes',
    rowCount: 200,
    cells: [
      head(['Date', 'Category', 'Amount (in USD)', 'Account', 'Comments']),
      ...INCOMES.map((r) => [dateCell(r[0]), cell(r[1], INCOME_CATEGORIES), cell(r[2]), cell(r[3], ACCOUNTS), cell(r[4])]),
    ],
  };
  const workbook = { id: 'fake', title: 'December', tabs: [expenses, incomes] };
  if (adhocs) {
    const put = (row: number, amount: string | number, comment: string) => {
      expenses.cells[row][12] = cell(amount);
      expenses.cells[row][13] = cell(comment);
    };
    put(9, 'Ad Hocs', '');
    put(10, 'Amount', 'Comment');
    ADHOCS.forEach(([amount, comment], i) => put(11 + i, amount, comment));
  }
  recalculate(expenses);
  return workbook;
}

/** Stands in for the sheet's own formulas, which only run in Google Sheets. */
function recalculate(tab: Tab) {
  const rows = tab.cells.slice(1).map((r) => ({
    by: r[2]?.effective?.stringValue,
    for: r[3]?.effective?.stringValue,
    amount: r[4]?.effective?.numberValue ?? 0,
    rate: r[6]?.effective?.numberValue ?? 0,
    split: r[7]?.effective?.stringValue === 'Yes',
  }));
  const total = rows.reduce((t, r) => t + r.amount, 0);
  const cashback = rows.reduce((t, r) => t + r.amount * r.rate, 0);
  const hasAdhocs = tab.cells[9][12]?.effective?.stringValue === 'Ad Hocs';
  const carry = hasAdhocs
    ? tab.cells.slice(11).reduce((t, r) => t + (r[12]?.effective?.numberValue ?? 0), CARRY_BASE)
    : 0;
  let owed = carry;
  for (const r of rows.filter((r) => r.split)) {
    if (r.by === 'Alex') owed += r.amount;
    if (r.for === 'Both') owed -= r.amount / 2;
    if (r.for === 'Alex' || (r.by === 'Alex' && r.for === 'Group')) owed -= r.amount;
  }
  const put = (row: number, label: string, value: number, formatted: string, col = 10) => {
    tab.cells[row][col] = { entered: { stringValue: label }, effective: { stringValue: label } };
    tab.cells[row][col + 1] = { entered: { formulaValue: '=SAMPLE()' }, effective: { numberValue: value }, formatted };
  };
  put(7, 'Weighted Cashback (%)', cashback / total, `${((cashback / total) * 100).toFixed(2)}%`);
  put(8, 'Cashback Earned ($)', cashback, cashback.toFixed(2));
  put(9, 'Total Spend ($)', total, total.toFixed(2));
  put(10, owed > 0 ? 'Sam owes Alex ($)' : 'Alex owes Sam ($)', owed, owed.toFixed(2));
  if (hasAdhocs) put(7, 'Carry Over', carry, carry.toFixed(2), 12);
}

/** With `adhocs`, the sheet has the 2027 layout: an Ad Hocs list that feeds Carry Over. */
export function createFakeBackend({ adhocs = false } = {}): Backend {
  const workbook = build(adhocs);
  return {
    load: async () => structuredClone(workbook),
    async write(_id, writes) {
      for (const { sheetId, row, col, value, numberFormat } of writes) {
        const tab = workbook.tabs.find((t) => t.sheetId === sheetId)!;
        while (tab.cells.length <= row) tab.cells.push([]);
        const old = tab.cells[row][col];
        const filled = Object.keys(value).length > 0;
        tab.cells[row][col] = {
          options: old?.options,
          numberFormat: numberFormat ?? old?.numberFormat,
          entered: filled ? value : undefined,
          effective: filled ? evaluate(value) : undefined,
        };
      }
      recalculate(workbook.tabs[0]);
    },
  };
}
