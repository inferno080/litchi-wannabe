const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdWhole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usdShort = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact' });

export const money = (value: number) => usd.format(value);
export const moneyWhole = (value: number) => usdWhole.format(value);
export const moneyShort = (value: number) => usdShort.format(value);
export const percent = (fraction: number) => `${Number((fraction * 100).toFixed(2))}%`;

export const KIND_LABELS = {
  expense: { one: 'Expense', many: 'Expenses' },
  income: { one: 'Income', many: 'Incomes' },
  adhoc: { one: 'Ad hoc', many: 'Ad hocs' },
} as const;

const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  return (iso: string) => formatter.format(at(iso));
};
export const shortDate = format({ month: 'short', day: 'numeric' });
export const longDate = format({ weekday: 'long', month: 'short', day: 'numeric' });
