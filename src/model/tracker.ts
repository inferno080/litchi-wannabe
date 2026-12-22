export interface SheetFile {
  id: string;
  name: string;
  /** The folder the sheet sits in, or '' for one directly in the tracker folder. */
  year: string;
  canEdit: boolean;
}

export interface YearGroup {
  year: string;
  sheets: SheetFile[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** 1 to 12 for names that start with a month, such as "December_copy". Otherwise 0. */
function monthOf(name: string): number {
  return MONTHS.indexOf(name.trim().slice(0, 3).toLowerCase()) + 1;
}

/** Newest year first, and newest month first within it. */
export function groupByYear(sheets: SheetFile[]): YearGroup[] {
  const groups = new Map<string, SheetFile[]>();
  for (const sheet of sheets) groups.set(sheet.year, [...(groups.get(sheet.year) ?? []), sheet]);
  return [...groups]
    .map(([year, list]) => ({
      year,
      sheets: list.sort((a, b) => monthOf(b.name) - monthOf(a.name) || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.year.localeCompare(a.year, undefined, { numeric: true }));
}

/**
 * Whether a sharing role allows edits. Only a definite "reader" (Viewer or Commenter)
 * counts as view-only: if Google leaves the role out, the controls stay and Google
 * itself refuses the save when the person isn't allowed.
 */
export const roleCanEdit = (role: string | undefined) => role !== 'reader';

/** Accepts a Drive folder link or a bare folder id. */
export function folderId(input: string | undefined): string | null {
  const text = input?.trim() ?? '';
  return /\/folders\/([\w-]+)/.exec(text)?.[1] ?? (/^[\w-]{10,}$/.test(text) ? text : null);
}
