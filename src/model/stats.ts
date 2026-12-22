import type { Entry, Field, Month, SummaryItem } from './types';

export interface Slice {
  label: string;
  value: number;
}

export function totalBy(entries: Entry[], field: Extract<Field, 'category' | 'account' | 'spentFor'>): Slice[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    const label = entry[field] || 'Not set';
    totals.set(label, (totals.get(label) ?? 0) + entry.amount);
  }
  return [...totals]
    .map(([label, value]) => ({ label, value }))
    .filter((slice) => Math.abs(slice.value) >= 0.005)
    .sort((a, b) => b.value - a.value);
}

/** Total spent up to and including each day, with no gaps between days. */
export function runningTotal(entries: Entry[]): { x: string; y: number }[] {
  const daily = new Map<string, number>();
  for (const e of entries) if (e.date) daily.set(e.date, (daily.get(e.date) ?? 0) + e.amount);
  const days = [...daily.keys()].sort();
  if (!days.length) return [];
  const points: { x: string; y: number }[] = [];
  const day = new Date(`${days[0]}T00:00:00Z`);
  let total = 0;
  // Capped at a year so one mistyped date can't produce an endless chart.
  for (let i = 0; i < 366; i++) {
    const iso = day.toISOString().slice(0, 10);
    if (iso > days[days.length - 1]) break;
    total += daily.get(iso) ?? 0;
    points.push({ x: iso, y: Math.round(total * 100) / 100 });
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return points;
}

export const sum = (entries: Entry[]) => entries.reduce((total, e) => total + e.amount, 0);

/** Sorts the sheet's own calculated figures into the ones Home gives a place to. */
export function headline(month: Month) {
  const rest = [...month.summary];
  const take = (pattern: RegExp): SummaryItem | undefined => {
    const index = rest.findIndex((item) => pattern.test(item.label));
    return index < 0 ? undefined : rest.splice(index, 1)[0];
  };
  return {
    spend: take(/^total spend/i),
    balance: take(/\bowes\b/i),
    cashback: take(/^cash ?back earned/i),
    rate: take(/^weighted cash ?back/i),
    carryOver: take(/^carry[- ]?over/i),
    rest,
  };
}

/**
 * What an ad hoc above zero, and one below zero, mean for who owes whom.
 * The names come from the sheet's own balance label, which it swaps by sign.
 */
export function adhocMeanings(month: Month): { up: string; down: string } {
  const { balance } = headline(month);
  const names = /^(.+?) owes (.+?)\s*(?:\(.*\))?$/i.exec(balance?.label ?? '');
  if (!names || typeof balance?.value !== 'number') return { up: 'Raises carry over', down: 'Lowers carry over' };
  const shown = `${names[1]} owes ${names[2]}`;
  const other = `${names[2]} owes ${names[1]}`;
  return balance.value > 0 ? { up: shown, down: other } : { up: other, down: shown };
}
