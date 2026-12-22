import type { Cell } from './types';

const DAY = 86_400_000;
const EPOCH = Date.UTC(1899, 11, 30);

/** Sheets stores dates as days since 30 December 1899. */
export function serialToIso(serial: number): string {
  return new Date(EPOCH + Math.floor(serial) * DAY).toISOString().slice(0, 10);
}

export function isoToSerial(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const time = match ? Date.UTC(+match[1], +match[2] - 1, +match[3]) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== iso) {
    throw new Error('Enter a valid date.');
  }
  return (time - EPOCH) / DAY;
}

export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function cellText(cell: Cell | undefined): string {
  const v = cell?.effective;
  if (!v) return '';
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.numberValue !== undefined) return String(v.numberValue);
  if (v.boolValue !== undefined) return v.boolValue ? 'TRUE' : 'FALSE';
  return '';
}

/**
 * Evaluates plain arithmetic such as "6.28 + 4.28" or "(8 + 6) / 2".
 * Returns null for anything else, so cell references and functions never pass.
 */
export function evaluateArithmetic(input: string): number | null {
  const tokens = input.match(/\d+\.?\d*|\.\d+|[-+*/()]|\S/g) ?? [];
  let at = 0;

  function factor(): number {
    const token = tokens[at++];
    if (token === '-') return -factor();
    if (token === '+') return factor();
    if (token === '(') {
      const value = sum();
      if (tokens[at++] !== ')') return NaN;
      return value;
    }
    return token !== undefined && /^[\d.]+$/.test(token) ? Number(token) : NaN;
  }
  function product(): number {
    let value = factor();
    while (tokens[at] === '*' || tokens[at] === '/') {
      value = tokens[at++] === '*' ? value * factor() : value / factor();
    }
    return value;
  }
  function sum(): number {
    let value = product();
    while (tokens[at] === '+' || tokens[at] === '-') {
      value = tokens[at++] === '+' ? value + product() : value - product();
    }
    return value;
  }

  const value = sum();
  return at === tokens.length && Number.isFinite(value) ? value : null;
}

export const isPlainNumber = (text: string) => /^-?(\d+\.?\d*|\.\d+)$/.test(text.trim());
