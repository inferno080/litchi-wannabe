import { Button, Card, chakra, Drawer, Flex, Heading, HStack, Input, SimpleGrid, Stack, Stat, Text } from '@chakra-ui/react';
import { X } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { kindsOf, tableOf } from '../model/parse';
import { adhocMeanings, headline, runningTotal, sum, totalBy } from '../model/stats';
import type { Entry, Kind, Month } from '../model/types';
import { RankedBars, RunningTotal } from './Charts';
import { KIND_LABELS, longDate, money, moneyWhole, percent } from './format';
import { Sheet, Switcher } from './parts';
import { useSlideIn } from './swipe';

export interface Filter {
  field: 'category' | 'account' | 'spentFor';
  value: string;
}

const number = (value: unknown) => (typeof value === 'number' ? value : undefined);

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card.Root as="section" borderRadius="2xl" borderWidth="0">
      <Card.Body p="5">
        <Flex justify="space-between" align="center" mb="2" minH="8">
          <Heading as="h2" size="md">{title}</Heading>
          {action}
        </Flex>
        {children}
      </Card.Body>
    </Card.Root>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <Text color="fg.muted" py="3">{children}</Text>;

export function Home({ month, canEdit, onOpen, onSeeAll }: { month: Month; canEdit: boolean; onOpen: (e: Entry) => void; onSeeAll: (kind: Kind) => void }) {
  const { spend, balance, cashback, rate, carryOver, rest } = headline(month);
  const spent = number(spend?.value) ?? sum(month.expenses.entries);
  const income = month.incomes ? sum(month.incomes.entries) : null;
  const owed = number(balance?.value);
  const recent = month.expenses.entries.slice(-5).reverse();
  const cashbackValue = number(cashback?.value);
  const rateValue = number(rate?.value);
  const others = carryOver && !month.adhocs ? [carryOver, ...rest] : rest;

  return (
    <>
      <Stat.Root as="section" pt="2" gap="0">
        <Stat.Label fontSize="md">Spent this month</Stat.Label>
        <Stat.ValueText fontSize="clamp(2.75rem, 14vw, 3.75rem)" fontWeight="700" lineHeight="1.15" letterSpacing="-0.03em" fontVariantNumeric="normal">
          {money(spent)}
        </Stat.ValueText>
        {income !== null && <Stat.HelpText fontSize="md">{money(income)} came in</Stat.HelpText>}
      </Stat.Root>

      {balance && owed !== undefined && (
        <Flex as="section" bg="litchi.solid" color="litchi.contrast" borderRadius="2xl" px="5" py="4" justify="space-between" align="baseline" wrap="wrap" columnGap="4">
          <Text>{balance.label.replace(/\s*\(.*\)\s*$/, '')}</Text>
          <Text fontSize="2xl" fontWeight="700">{money(Math.abs(owed))}</Text>
        </Flex>
      )}

      {(cashbackValue !== undefined || rateValue !== undefined) && (
        <SimpleGrid columns={2} gap="5">
          {cashbackValue !== undefined && <Figure label="Cashback earned" value={money(cashbackValue)} />}
          {rateValue !== undefined && <Figure label="Average cashback" value={percent(rateValue)} />}
        </SimpleGrid>
      )}

      <Panel title="Spending so far">
        <RunningTotal points={runningTotal(month.expenses.entries)} />
      </Panel>

      <Panel title="Latest expenses" action={<Button variant="ghost" me="-3" color="litchi.fg" onClick={() => onSeeAll('expense')}>See all</Button>}>
        {recent.length ? <EntryList entries={recent} onOpen={onOpen} /> : <Empty>{canEdit ? 'No expenses yet. Tap Add to enter the first one.' : 'No expenses yet.'}</Empty>}
      </Panel>

      {month.adhocs && (
        <Panel title="Carry over" action={<Button variant="ghost" me="-3" color="litchi.fg" onClick={() => onSeeAll('adhoc')}>See ad hocs</Button>}>
          <Stack gap="3">
            {carryOver && <Line label="Total" value={typeof carryOver.value === 'number' ? money(carryOver.value) : carryOver.formatted} />}
            <Line label="Ad hocs this month" value={money(sum(month.adhocs.entries))} />
          </Stack>
        </Panel>
      )}

      {others.length > 0 && (
        <Panel title="Also in your sheet">
          <Stack gap="3">
            {others.map((item) => <Line key={item.label} label={item.label} value={item.formatted} />)}
          </Stack>
        </Panel>
      )}
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Flex justify="space-between" gap="4">
      <Text color="fg.muted">{label}</Text>
      <Text fontWeight="600">{value}</Text>
    </Flex>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Stat.Root gap="0">
      <Stat.Label>{label}</Stat.Label>
      <Stat.ValueText fontVariantNumeric="normal">{value}</Stat.ValueText>
    </Stat.Root>
  );
}

function EntryList({ entries, onOpen, note }: { entries: Entry[]; onOpen: (e: Entry) => void; note?: (e: Entry) => string }) {
  return (
    <Stack as="ul" gap="0" listStyleType="none" separator={<chakra.li aria-hidden borderTopWidth="1px" />}>
      {entries.map((entry) => <EntryRow key={entry.row} entry={entry} onOpen={onOpen} note={note?.(entry)} />)}
    </Stack>
  );
}

function EntryRow({ entry, onOpen, note }: { entry: Entry; onOpen: (e: Entry) => void; note?: string }) {
  const people = [entry.spentBy, entry.spentFor && `for ${entry.spentFor}`].filter(Boolean).join(' ');
  const income = entry.kind === 'income';
  return (
    <chakra.li>
      <chakra.button
        type="button"
        w="full"
        minH="16"
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        gap="4"
        textAlign="start"
        cursor="pointer"
        focusRing="outside"
        borderRadius="md"
        onClick={() => onOpen(entry)}
      >
        <Stack gap="0" minW="0">
          <Text truncate>{entry.comments || entry.category || 'No description'}</Text>
          <Text truncate color="fg.muted" fontSize="sm">{note ?? [entry.category, people || entry.account].filter(Boolean).join(', ')}</Text>
        </Stack>
        <Text fontWeight="600" fontVariantNumeric="tabular-nums" color={income ? 'income' : 'fg'}>
          {income ? '+' : ''}{money(entry.kind === 'adhoc' ? Math.abs(entry.amount) : entry.amount)}
        </Text>
      </chakra.button>
    </chakra.li>
  );
}

/** Which way an ad hoc moves the balance, in the sheet's own words. */
const adhocNote = (month: Month) => {
  const { up, down } = adhocMeanings(month);
  return (entry: Entry) => (entry.amount < 0 ? down : up);
};

/** What a viewer sees in place of the edit form. */
export function EntryDetails({ entry, month, onClose }: { entry: Entry; month: Month; onClose: () => void }) {
  const adhoc = entry.kind === 'adhoc';
  const rows: [string, string][] = [
    ['Effect', adhoc ? adhocNote(month)(entry) : ''],
    ['Date', entry.date && longDate(entry.date)],
    ['Category', entry.category],
    ['Spent by', entry.spentBy],
    ['Spent for', entry.spentFor],
    ['Account', entry.account],
    ['Cashback', entry.cashback === null ? '' : percent(entry.cashback)],
    ['Auto-split', entry.autoSplit],
  ];
  return (
    <Sheet title={entry.comments || entry.category || 'Entry'} onClose={onClose}>
      <Drawer.Body px="5" pb="calc(1.5rem + env(safe-area-inset-bottom))">
        <Text fontSize="4xl" fontWeight="700" mb="4">{money(adhoc ? Math.abs(entry.amount) : entry.amount)}</Text>
        <Stack gap="3">
          {rows.filter(([, value]) => value).map(([label, value]) => (
            <Flex key={label} justify="space-between" gap="4">
              <Text color="fg.muted">{label}</Text>
              <Text textAlign="end">{value}</Text>
            </Flex>
          ))}
        </Stack>
      </Drawer.Body>
    </Sheet>
  );
}

interface EntriesProps {
  month: Month;
  kind: Kind;
  filter: Filter | null;
  onKind: (kind: Kind) => void;
  onClearFilter: () => void;
  onOpen: (e: Entry) => void;
}

export function Entries({ month, kind, filter, onKind, onClearFilter, onOpen }: EntriesProps) {
  const [query, setQuery] = useState('');
  const all = tableOf(month, kind)?.entries ?? [];
  const kinds = kindsOf(month);
  const adhoc = kind === 'adhoc';
  const list = useRef<HTMLDivElement>(null);
  useSlideIn(list, kinds.indexOf(kind));
  const needle = query.trim().toLowerCase();
  const shown = all.filter(
    (e) =>
      (!filter || (e[filter.field] || 'Not set') === filter.value) &&
      (!needle ||
        [e.comments, e.category, e.account, e.spentBy, e.spentFor, e.amount.toFixed(2)].some((text) =>
          text.toLowerCase().includes(needle),
        )),
  );
  const total = sum(shown);
  const days = new Map<string, Entry[]>();
  for (const e of [...shown].reverse()) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  const ordered = [...days].sort(([a], [b]) => b.localeCompare(a));

  return (
    <>
      {kinds.length > 1 && (
        <Switcher
          label="Entries to show"
          value={kind}
          options={kinds.map((value) => ({ value, label: KIND_LABELS[value].many }))}
          onChange={onKind}
        />
      )}
      <Stack ref={list} gap="5">
        <Input
          type="search"
          size="lg"
          bg="bg"
          borderRadius="xl"
          aria-label="Search entries"
          placeholder="Search entries"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <HStack justify="space-between" minH="10">
          <Text>{shown.length} {shown.length === 1 ? 'entry' : 'entries'}, {adhoc ? `${money(Math.abs(total))} ${total < 0 ? 'off' : 'added to'} the carry over` : money(total)}</Text>
          {filter && (
            <Button variant="subtle" borderRadius="full" aria-label={`Clear filter: ${filter.value}`} onClick={onClearFilter}>
              {filter.value} <X />
            </Button>
          )}
        </HStack>
        {ordered.map(([date, entries]) => (
          <section key={date}>
            {!adhoc && (
              <Flex justify="space-between" color="fg.muted" fontSize="sm" mb="2">
                <Heading as="h2" size="sm" fontWeight="500">{date ? longDate(date) : 'No date'}</Heading>
                <Text>{money(sum(entries))}</Text>
              </Flex>
            )}
            <Card.Root borderRadius="2xl" borderWidth="0">
              <Card.Body px="5" py="1"><EntryList entries={entries} onOpen={onOpen} note={adhoc ? adhocNote(month) : undefined} /></Card.Body>
            </Card.Root>
          </section>
        ))}
        {!shown.length && <Empty>{all.length ? 'No entries match. Try another search or clear the filter.' : 'No entries yet.'}</Empty>}
      </Stack>
    </>
  );
}

export function Charts({ month, onFilter }: { month: Month; onFilter: (kind: Kind, filter: Filter) => void }) {
  const { entries } = month.expenses;
  const pick = (field: Filter['field'], kind: Kind = 'expense') => (value: string) => onFilter(kind, { field, value });
  const income = month.incomes?.entries ?? [];
  const spent = sum(entries);
  const earned = sum(income);
  return (
    <>
      <Text color="fg.muted">Tap a bar to see its entries.</Text>
      <Panel title="Expenses by category">
        <RankedBars label="Expenses by category" slices={totalBy(entries, 'category')} onPick={pick('category')} />
      </Panel>
      {month.expenses.columns.spentFor !== undefined && (
        <Panel title="Who it was for">
          <RankedBars label="Expenses by person" slices={totalBy(entries, 'spentFor')} onPick={pick('spentFor')} />
        </Panel>
      )}
      {month.expenses.columns.account !== undefined && (
        <Panel title="Expenses by account">
          <RankedBars label="Expenses by account" slices={totalBy(entries, 'account')} onPick={pick('account')} />
        </Panel>
      )}
      {income.length > 0 && (
        <Panel title="Income by source">
          <RankedBars label="Income by source" tone="income" slices={totalBy(income, 'category')} onPick={pick('category', 'income')} />
          <Text color="fg.muted" mt="4">
            {earned >= spent
              ? `${moneyWhole(earned - spent)} more came in than went out.`
              : `${moneyWhole(spent - earned)} more went out than came in.`}
          </Text>
        </Panel>
      )}
    </>
  );
}
