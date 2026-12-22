/** A cell's stored value, in the shape the Sheets API uses. */
export interface CellValue {
  numberValue?: number;
  stringValue?: string;
  boolValue?: boolean;
  formulaValue?: string;
  errorValue?: { type?: string; message?: string };
}

export interface Cell {
  /** What was typed: a literal, or a formula. Missing on empty and spilled cells. */
  entered?: CellValue;
  /** What the cell evaluates to. */
  effective?: CellValue;
  formatted?: string;
  /** Dropdown choices, when the cell has a list validation. */
  options?: string[];
  numberFormat?: { type: string; pattern?: string };
}

export interface Tab {
  sheetId: number;
  title: string;
  rowCount: number;
  /** cells[row][col], zero-based. Rows and columns past the end are empty. */
  cells: Cell[][];
}

export interface Workbook {
  id: string;
  title: string;
  tabs: Tab[];
}

export interface CellWrite {
  sheetId: number;
  row: number;
  col: number;
  value: CellValue;
  numberFormat?: Cell['numberFormat'];
}

export interface Backend {
  load(id: string): Promise<Workbook>;
  write(id: string, writes: CellWrite[]): Promise<void>;
}

export const FIELDS = [
  'date',
  'category',
  'spentBy',
  'spentFor',
  'amount',
  'account',
  'cashback',
  'autoSplit',
  'comments',
] as const;
export type Field = (typeof FIELDS)[number];
/** An ad hoc is an amount and a comment that the sheet adds to its Carry Over. */
export type Kind = 'expense' | 'income' | 'adhoc';

export interface Entry {
  kind: Kind;
  /** Zero-based row in the tab. */
  row: number;
  /** ISO yyyy-mm-dd, or '' when the cell holds no date. */
  date: string;
  category: string;
  spentBy: string;
  spentFor: string;
  amount: number;
  account: string;
  /** A fraction: 0.05 is 5%. */
  cashback: number | null;
  autoSplit: string;
  comments: string;
  /** Fields whose cell holds a formula. The app never writes to these. */
  locked: Field[];
  /** The arithmetic behind the amount, e.g. "6.28+4.28", when there is one. */
  amountFormula?: string;
}

export interface Table {
  kind: Kind;
  tab: Tab;
  /** Zero-based row of the headings. Entries sit below it. */
  headerRow: number;
  columns: Partial<Record<Field, number>>;
  entries: Entry[];
  options: Partial<Record<Field, string[]>>;
}

export interface SummaryItem {
  label: string;
  value: number | string;
  formatted: string;
}

export interface Month {
  workbook: Workbook;
  expenses: Table;
  incomes: Table | null;
  /** The Ad Hocs list beside the expenses table, on sheets that have one. */
  adhocs: Table | null;
  /** The label and value pairs the sheet calculates beside the expenses table. */
  summary: SummaryItem[];
}

/** Field values as typed in the form. Only fields present here are written. */
export type Draft = Partial<Record<Field, string>>;
