import { Box, Button, chakra, Drawer, Field as FormField, HStack, IconButton, Input, NativeSelect, RadioCard, Stack, Text } from '@chakra-ui/react';
import { Plus } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { tableOf } from '../model/parse';
import { suggestCashback } from '../model/save';
import { adhocMeanings } from '../model/stats';
import type { Draft, Entry, Field, Kind, Month, Table } from '../model/types';
import { evaluateArithmetic, isPlainNumber, todayIso } from '../model/values';
import { KIND_LABELS, money } from './format';
import { Problem, Sheet, Switcher } from './parts';

interface Props {
  month: Month;
  /** The entry being edited, or null for a new one. */
  original: Entry | null;
  onSave: (kind: Kind, draft: Draft) => Promise<void>;
  onClose: () => void;
  /** Present when the Google sign-in has run out. */
  onSignIn?: () => Promise<void>;
}

type Values = Record<Field, string>;

const asPercent = (rate: number | null) => (rate === null ? '' : String(Number((rate * 100).toFixed(4))));

function initialValues(entry: Entry | null, table: Table): Values {
  if (entry) {
    return {
      ...entry,
      // An ad hoc's sign is picked separately, since phone number pads have no minus key.
      amount: entry.amountFormula ?? String(entry.kind === 'adhoc' ? Math.abs(entry.amount) : entry.amount),
      cashback: asPercent(entry.cashback),
    };
  }
  const last = table.entries.at(-1);
  const splits = table.options.autoSplit ?? [];
  return {
    date: todayIso(),
    category: '',
    spentBy: last?.spentBy ?? '',
    spentFor: '',
    amount: '',
    account: '',
    cashback: '',
    autoSplit: splits.find((s) => /^yes$/i.test(s)) ?? splits[0] ?? '',
    comments: '',
  };
}

export function EntryForm({ month, original, onSave, onClose, onSignIn }: Props) {
  const [kind, setKind] = useState<Kind>(original?.kind ?? 'expense');
  const table = tableOf(month, kind) ?? month.expenses;
  const adhoc = kind === 'adhoc';
  const meanings = adhocMeanings(month);
  const startSign = original && original.amount < 0 ? 'down' : 'up';
  const [sign, setSign] = useState<'up' | 'down'>(startSign);
  const [start, setStart] = useState(() => initialValues(original, table));
  const [values, setValues] = useState(start);
  const [ownRate, setOwnRate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  const has = (field: Field) => table.columns[field] !== undefined;
  const locked = (field: Field) => original?.locked.includes(field) ?? false;

  function set(field: Field, value: string) {
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (!original && !ownRate && (field === 'account' || field === 'category') && next.account) {
        next.cashback = asPercent(suggestCashback(table, next.account, next.category));
      }
      return next;
    });
  }

  function switchKind(next: Kind) {
    const nextTable = tableOf(month, next) ?? month.expenses;
    const fresh = { ...initialValues(null, nextTable), date: values.date, amount: values.amount, comments: values.comments };
    setKind(next);
    setStart(fresh);
    setValues(fresh);
    setOwnRate(false);
  }

  /** Phone number pads have no + key, so this button adds one. */
  function insertPlus() {
    set('amount', `${values.amount.trim().replace(/\+$/, '')}+`);
    amountRef.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const draft: Draft = {};
    for (const field of Object.keys(table.columns) as Field[]) {
      if (locked(field)) continue;
      if (original ? values[field] !== start[field] : values[field].trim() !== '') draft[field] = values[field];
    }
    if (adhoc && !locked('amount') && (draft.amount !== undefined || sign !== startSign)) {
      const size = evaluateArithmetic(values.amount);
      if (size === null || size <= 0) return setError('Enter an amount above zero, such as 12.50 or 6.28+4.28.');
      const plain = isPlainNumber(values.amount);
      draft.amount = sign === 'up' ? values.amount : plain ? `-${values.amount.trim()}` : `-(${values.amount.trim()})`;
    }
    if (original && !Object.keys(draft).length) return onClose();
    if (!original && has('spentFor') && !values.spentFor) {
      // The sheet's "who owes who" formula skips rows where this is blank.
      return setError('Choose who it was spent for.');
    }
    setSaving(true);
    setError('');
    try {
      await onSave(kind, draft);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The entry could not be saved.');
      setSaving(false);
    }
  }

  const total = evaluateArithmetic(values.amount);
  const isSum = total !== null && !isPlainNumber(values.amount);

  const choices = (field: 'spentBy' | 'spentFor' | 'autoSplit', label: string) =>
    has(field) && (
      <Choices
        label={label}
        value={values[field]}
        options={withCurrent(table.options[field], values[field]).map((value) => ({ value, label: value }))}
        disabled={locked(field)}
        onChange={(value) => set(field, value)}
      />
    );

  const picker = (field: 'category' | 'account', label: string, required: boolean) =>
    has(field) && (
      <FormField.Root required={required} disabled={locked(field)}>
        <FormField.Label>{label}</FormField.Label>
        <NativeSelect.Root size="lg">
          <NativeSelect.Field bg="bg" borderRadius="xl" value={values[field]} onChange={(e) => set(field, e.target.value)}>
            <option value="" disabled={required}>Choose…</option>
            {withCurrent(table.options[field], values[field]).map((option) => <option key={option}>{option}</option>)}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
      </FormField.Root>
    );

  const noun = KIND_LABELS[kind].one.toLowerCase();
  const kinds = (['expense', 'income', 'adhoc'] as const).filter((k) => tableOf(month, k));
  return (
    <Sheet title={original ? `Edit ${noun}` : `Add ${noun}`} onClose={onClose}>
      <chakra.form onSubmit={submit} display="contents">
        <Drawer.Body px="5" pb="5">
          <Stack gap="5">
            {!original && kinds.length > 1 && (
              <Switcher
                label="Type of entry"
                value={kind}
                options={kinds.map((value) => ({ value, label: KIND_LABELS[value].one }))}
                onChange={switchKind}
              />
            )}

            <FormField.Root required disabled={locked('amount')}>
              <FormField.Label>Amount (USD)</FormField.Label>
              <HStack w="full" gap="3">
                <Input
                  ref={amountRef}
                  variant="flushed"
                  h="14"
                  fontSize="4xl"
                  fontWeight="700"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={values.amount}
                  onChange={(e) => set('amount', e.target.value)}
                />
                {!locked('amount') && (
                  <IconButton type="button" size="lg" variant="subtle" borderRadius="xl" aria-label="Add another amount" onClick={insertPlus}>
                    <Plus />
                  </IconButton>
                )}
              </HStack>
              <Text color="fg.muted" fontSize="sm">
                {locked('amount')
                  ? `${money(original!.amount)}. This is a formula, so change it in Google Sheets.`
                  : isSum
                    ? `Adds up to ${money(total)}`
                    : 'Tap + to add up several receipts'}
              </Text>
            </FormField.Root>

            {adhoc && (
              <Choices
                label="What it means"
                value={sign}
                options={[{ value: 'up', label: meanings.up }, { value: 'down', label: meanings.down }]}
                disabled={locked('amount')}
                onChange={setSign}
              />
            )}
            {picker('category', 'Category', true)}
            {has('date') && (
              <FormField.Root required disabled={locked('date')}>
                <FormField.Label>Date</FormField.Label>
                <Input size="lg" borderRadius="xl" type="date" value={values.date} onChange={(e) => set('date', e.target.value)} />
              </FormField.Root>
            )}
            {choices('spentBy', 'Spent by')}
            {choices('spentFor', 'Spent for')}
            {picker('account', 'Account', false)}
            {has('cashback') && (
              <FormField.Root disabled={locked('cashback')}>
                <FormField.Label>Cashback %</FormField.Label>
                <Input
                  size="lg"
                  borderRadius="xl"
                  inputMode="decimal"
                  autoComplete="off"
                  value={values.cashback}
                  onChange={(e) => {
                    setOwnRate(true);
                    set('cashback', e.target.value);
                  }}
                />
              </FormField.Root>
            )}
            {choices('autoSplit', 'Auto-split')}
            {has('comments') && (
              <FormField.Root disabled={locked('comments')}>
                <FormField.Label>Comment</FormField.Label>
                <Input size="lg" borderRadius="xl" autoComplete="off" value={values.comments} onChange={(e) => set('comments', e.target.value)} />
              </FormField.Root>
            )}
          </Stack>
        </Drawer.Body>

        <Box px="5" pt="3" pb="calc(1rem + env(safe-area-inset-bottom))" borderTopWidth="1px">
          <Stack gap="3">
            {error && <Problem>{error}</Problem>}
            {onSignIn && (
              <Button
                type="button"
                size="xl"
                variant="outline"
                borderRadius="xl"
                onClick={() => onSignIn().then(() => setError(''), (reason: Error) => setError(reason.message))}
              >
                Sign in again
              </Button>
            )}
            <Button type="submit" size="xl" borderRadius="xl" loading={saving} loadingText="Saving…">
              {original ? 'Save changes' : `Add ${noun}`}
            </Button>
          </Stack>
        </Box>
      </chakra.form>
    </Sheet>
  );
}

function Choices<T extends string>({ label, value, options, disabled, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <RadioCard.Root
      size="sm"
      value={value}
      disabled={disabled}
      onValueChange={(event) => event.value && onChange(event.value as T)}
    >
      <RadioCard.Label fontSize="sm">{label}</RadioCard.Label>
      <HStack gap="2" wrap="wrap">
        {options.map((option) => (
          <RadioCard.Item
            key={option.value}
            value={option.value}
            flex="1 0 auto"
            borderRadius="xl"
            _checked={{ bg: 'litchi.solid', color: 'litchi.contrast', borderColor: 'litchi.solid', boxShadow: 'none' }}
          >
            <RadioCard.ItemHiddenInput />
            <RadioCard.ItemControl justifyContent="center" minH="11" alignItems="center" py="0">
              <RadioCard.ItemText flex="none">{option.label}</RadioCard.ItemText>
            </RadioCard.ItemControl>
          </RadioCard.Item>
        ))}
      </HStack>
    </RadioCard.Root>
  );
}

/** Keeps a value that is no longer in the dropdown from vanishing on edit. */
function withCurrent(options: string[] = [], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : options;
}
