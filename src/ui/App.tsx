import { Badge, Box, Button, chakra, Container, Drawer, Flex, Grid, Heading, HStack, IconButton, Image, Stack, Text } from '@chakra-ui/react';
import { ChartNoAxesColumn, ChevronDown, House, List, Plus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { googleBackend, googleReady, isSignedIn, listSheets, prepareGoogle, SignInNeeded, signIn, signOut } from '../backend/google';
import { kindsOf, parseMonth, tableOf } from '../model/parse';
import { saveEntry } from '../model/save';
import { groupByYear, type SheetFile } from '../model/tracker';
import type { Draft, Entry, Kind, Month } from '../model/types';
import { ThemeToggle, useColorMode } from './color-mode';
import { EntryForm } from './EntryForm';
import { KIND_LABELS } from './format';
import { Problem, Sheet } from './parts';
import { lastSheet, rememberSheet } from './storage';
import { useSlideIn, useSwipe } from './swipe';
import { toaster } from './toaster';
import { useUpdate } from './update';
import { Charts, Entries, EntryDetails, type Filter, Home } from './Views';

type Tab = 'home' | 'entries' | 'charts';
const TABS = [
  { value: 'home', label: 'Home', icon: <House /> },
  { value: 'entries', label: 'Entries', icon: <List /> },
  { value: 'charts', label: 'Charts', icon: <ChartNoAxesColumn /> },
] as const;
const message = (reason: unknown) => (reason instanceof Error ? reason.message : 'Something went wrong. Try again.');

export function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn);
  const [sheets, setSheets] = useState<SheetFile[] | null>(null);
  const [month, setMonth] = useState<Month | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [kind, setKind] = useState<Kind>('expense');
  const [filter, setFilter] = useState<Filter | null>(null);
  const [form, setForm] = useState<{ original: Entry | null } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const main = useRef<HTMLDivElement>(null);
  useSlideIn(main, TABS.findIndex(({ value }) => value === tab));
  // Older sheets have no ad hocs, so a change of month can leave that choice behind.
  const shownKind = month && tableOf(month, kind) ? kind : 'expense';
  // Swiping goes through the tabs on Entries on the way from Home to Charts.
  const stops = month
    ? TABS.flatMap<{ tab: Tab; kind: Kind }>(({ value }) => (value === 'entries' ? kindsOf(month).map((k) => ({ tab: value, kind: k })) : [{ tab: value, kind: shownKind }]))
    : [];
  useSwipe(!!month && !form && !choosing, (step) => {
    const next = stops[stops.findIndex((stop) => stop.tab === tab && stop.kind === shownKind) + step];
    if (!next) return;
    setTab(next.tab);
    if (next.kind !== shownKind) showKind(next.kind);
  });

  function showKind(next: Kind) {
    setKind(next);
    setFilter(null);
  }

  // Reloading ends the sign-in and clears the form, so it only happens by itself without either.
  const updateReady = useUpdate(!signedIn && !form && !busy);

  useEffect(() => {
    if (googleReady) prepareGoogle().catch(() => {});
  }, []);
  useEffect(() => {
    // Braces matter: some browsers return a promise here, which React would call as a cleanup.
    window.scrollTo(0, 0);
  }, [tab, shownKind, month?.workbook.id]);

  /** Runs one task at a time and shows what went wrong, if anything did. */
  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (reason) {
      if (reason instanceof SignInNeeded) setSignedIn(false);
      else setError(message(reason));
    } finally {
      setBusy(false);
    }
  }, []);

  async function openSheet(id: string) {
    const next = parseMonth(await googleBackend.load(id));
    rememberSheet(id);
    setMonth(next);
    setFilter(null);
    setChoosing(false);
  }
  const open = (file: SheetFile) => run(() => openSheet(file.id));

  /** Looks in the tracker folder again, so a sheet added since then shows up. */
  const findSheets = () => run(async () => setSheets(await listSheets()));

  const connect = () =>
    run(async () => {
      await signIn();
      setSignedIn(true);
      const found = await listSheets();
      setSheets(found);
      const id = month?.workbook.id ?? lastSheet();
      if (found.some((file) => file.id === id)) await openSheet(id!);
    });

  /** Checks the folder too, so a change to someone's access shows up here. */
  const refresh = () =>
    month &&
    run(async () => {
      setSheets(await listSheets());
      setMonth(parseMonth(await googleBackend.load(month.workbook.id)));
    });

  async function save(entryKind: Kind, draft: Draft) {
    const original = form?.original;
    try {
      const next = await saveEntry(
        googleBackend, month!.workbook.id, original ? { original, draft } : { kind: entryKind, draft },
      );
      setMonth(next);
      setForm(null);
      if (!original) setFilter(null);
      toaster.create({ title: original ? 'Changes saved' : `${KIND_LABELS[entryKind].one} added` });
    } catch (reason) {
      if (reason instanceof SignInNeeded) {
        setSignedIn(false);
        // Signing in from here keeps what was typed.
        throw new Error('Your Google sign-in ran out. Sign in again below, then save.');
      }
      throw reason;
    }
  }

  function leave() {
    signOut();
    setSignedIn(false);
    setSheets(null);
    setMonth(null);
    setChoosing(false);
    setTab('home');
  }

  if (!month) {
    return (
      <Box px="6" py="16">
        <Box position="fixed" top="3" right="3"><ThemeToggle /></Box>
        <Stack as="main" maxW="sm" mx="auto" minH="calc(100dvh - 8rem)" justify="center" gap="5">
          <Logo />
          <Text color="fg.muted" textAlign="center" textWrap="balance">
            Add expenses and see where the month went. Everything stays in your Google Sheet.
          </Text>
          {error && <Problem>{error}</Problem>}
          {!googleReady ? (
            <Text bg="bg.muted" borderRadius="xl" px="4" py="3" fontSize="sm">
              Google sign-in isn’t set up for this copy of the app yet. The README has the steps.
            </Text>
          ) : !signedIn ? (
            <Button size="xl" borderRadius="xl" loading={busy} onClick={connect}>Continue with Google</Button>
          ) : (
            <>
              <Heading as="h2" size="lg">Choose a month</Heading>
              <SheetList sheets={sheets} busy={busy} onOpen={open} />
              <Button size="xl" borderRadius="xl" variant="outline" loading={busy} onClick={findSheets}>Check for new sheets</Button>
            </>
          )}
        </Stack>
      </Box>
    );
  }

  const expired = !signedIn;
  const file = sheets?.find((f) => f.id === month.workbook.id);
  const canEdit = file?.canEdit ?? false;
  const title = [month.workbook.title, file?.year].filter(Boolean).join(', ');
  return (
    <Container maxW="35rem" px="5" pb="calc(7rem + env(safe-area-inset-bottom))">
      <Flex as="header" position="sticky" top="0" zIndex="docked" bg="bg.subtle" mx="-5" px="5" pt="calc(0.5rem + env(safe-area-inset-top))" pb="2" align="center" justify="space-between" gap="2">
        <Button variant="ghost" size="lg" ms="-2" px="2" minW="0" flexShrink="1" fontSize="lg" fontWeight="700" aria-label={`${title}, change month`} onClick={() => setChoosing(true)}>
          <Image src="./art/Litchi_Transparent_Small.png" alt="" h="9" />
          <Text truncate>{title}</Text>
          <ChevronDown />
        </Button>
        <HStack gap="0" me="-3">
          <IconButton aria-label="Refresh" variant="ghost" size="lg" loading={busy} onClick={refresh}><RefreshCw /></IconButton>
          <ThemeToggle />
        </HStack>
      </Flex>

      <Stack ref={main} as="main" gap="5">
        {!canEdit && <Badge size="lg" borderRadius="full" alignSelf="start">View only</Badge>}
        {updateReady && (
          <HStack bg="bg.muted" borderRadius="xl" px="4" py="1" justify="space-between">
            <Text fontSize="sm">A new version is ready. You’ll sign in again.</Text>
            <Button variant="ghost" color="litchi.fg" onClick={() => location.reload()}>Update</Button>
          </HStack>
        )}
        {expired && (
          <HStack bg="bg.muted" borderRadius="xl" px="4" py="1" justify="space-between">
            <Text fontSize="sm">Your Google sign-in ran out.</Text>
            <Button variant="ghost" color="litchi.fg" loading={busy} onClick={connect}>Sign in again</Button>
          </HStack>
        )}
        {error && !choosing && <Problem>{error}</Problem>}
        {tab === 'home' && (
          <Home
            month={month}
            canEdit={canEdit}
            onOpen={(original) => setForm({ original })}
            onSeeAll={(next) => { showKind(next); setTab('entries'); }}
          />
        )}
        {tab === 'entries' && (
          <Entries
            month={month}
            kind={shownKind}
            filter={filter}
            onKind={showKind}
            onClearFilter={() => setFilter(null)}
            onOpen={(original) => setForm({ original })}
          />
        )}
        {tab === 'charts' && <Charts month={month} onFilter={(k, f) => { setKind(k); setFilter(f); setTab('entries'); }} />}
      </Stack>

      <Grid
        as="nav"
        aria-label="Main"
        templateColumns={canEdit ? 'repeat(3, 1fr) 1.3fr' : 'repeat(3, 1fr)'}
        alignItems="center"
        gap="1"
        position="fixed"
        zIndex="docked"
        bottom="0"
        left="50%"
        transform="translateX(-50%)"
        w="full"
        maxW="35rem"
        bg="bg"
        borderTopWidth="1px"
        px="4"
        pt="2"
        pb="calc(0.5rem + env(safe-area-inset-bottom))"
      >
        {TABS.map(({ value, label, icon }) => (
          <Button
            key={value}
            variant="plain"
            h="14"
            px="0"
            flexDirection="column"
            gap="1"
            fontSize="xs"
            color={tab === value ? 'litchi.fg' : 'fg.muted'}
            aria-current={tab === value ? 'page' : undefined}
            onClick={() => setTab(value)}
          >
            {icon}{label}
          </Button>
        ))}
        {canEdit && <Button size="xl" borderRadius="xl" onClick={() => setForm({ original: null })}><Plus /> Add</Button>}
      </Grid>

      {form?.original && !canEdit && <EntryDetails month={month} entry={form.original} onClose={() => setForm(null)} />}
      {form && canEdit && (
        <EntryForm
          month={month}
          original={form.original}
          onSave={save}
          onClose={() => setForm(null)}
          onSignIn={expired ? async () => { await signIn(); setSignedIn(true); } : undefined}
        />
      )}
      {choosing && (
        <Sheet title="Choose a month" onClose={() => setChoosing(false)}>
          <Drawer.Body px="5" pb="calc(1.25rem + env(safe-area-inset-bottom))">
            <Stack gap="3">
              {error && <Problem>{error}</Problem>}
              <SheetList sheets={sheets} current={month.workbook.id} busy={busy} onOpen={open} />
              <Button size="xl" borderRadius="xl" loading={busy} onClick={findSheets}>Check for new sheets</Button>
              <Button size="xl" borderRadius="xl" variant="outline" onClick={leave}>Sign out</Button>
            </Stack>
          </Drawer.Body>
        </Sheet>
      )}
    </Container>
  );
}

function Logo() {
  const { colorMode } = useColorMode();
  // The full logo's lettering is dark, so dark mode pairs the fruit with live text.
  return colorMode === 'light' ? (
    <Image src="./art/Litchi_Transparent_Big.PNG" alt="Litchi" w="72" mx="auto" />
  ) : (
    <HStack justify="center" gap="4" py="6">
      <Image src="./art/Litchi_Transparent_Small.png" alt="" h="24" />
      <Heading as="h1" size="5xl">Litchi</Heading>
    </HStack>
  );
}

function SheetList({ sheets, current, busy, onOpen }: {
  sheets: SheetFile[] | null; current?: string; busy: boolean; onOpen: (file: SheetFile) => void;
}) {
  if (!sheets) return null;
  if (!sheets.length) return <Text color="fg.muted">There are no Google Sheets in your tracker folder yet.</Text>;
  return groupByYear(sheets).map((group) => (
    <Stack key={group.year} as="section" gap="1">
      <Heading as="h3" size="sm" color="fg.muted" fontWeight="500">{group.year || 'Not in a year folder'}</Heading>
      <Stack as="ul" gap="1" listStyleType="none">
        {group.sheets.map((file) => (
          <chakra.li key={file.id}>
            <Button w="full" size="xl" borderRadius="xl" justifyContent="flex-start" variant={file.id === current ? 'solid' : 'subtle'} disabled={busy} aria-current={file.id === current || undefined} onClick={() => onOpen(file)}>
              <Text truncate>{file.name}</Text>
            </Button>
          </chakra.li>
        ))}
      </Stack>
    </Stack>
  ));
}
