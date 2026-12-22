import { Box, Button, chakra, Container, Drawer, Flex, Grid, Heading, HStack, IconButton, Image, Stack, Text } from '@chakra-ui/react';
import { ChartNoAxesColumn, ChevronDown, House, List, Plus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createDemoBackend } from '../backend/demo';
import {
  googleBackend, googleReady, isSignedIn, type PickedFile, pickSheets, prepareGoogle, SignInNeeded, signIn, signOut,
} from '../backend/google';
import { parseMonth } from '../model/parse';
import { saveEntry } from '../model/save';
import type { Draft, Entry, Kind, Month } from '../model/types';
import { ThemeToggle, useColorMode } from './color-mode';
import { EntryForm } from './EntryForm';
import { Problem, Sheet } from './parts';
import { rememberSheets, savedSheets } from './storage';
import { toaster } from './toaster';
import { Charts, Entries, type Filter, Home } from './Views';

type Tab = 'home' | 'entries' | 'charts';
const TABS = [
  { value: 'home', label: 'Home', icon: <House /> },
  { value: 'entries', label: 'Entries', icon: <List /> },
  { value: 'charts', label: 'Charts', icon: <ChartNoAxesColumn /> },
] as const;
const message = (reason: unknown) => (reason instanceof Error ? reason.message : 'Something went wrong. Try again.');

export function App() {
  const [demo, setDemo] = useState(false);
  const [signedIn, setSignedIn] = useState(isSignedIn);
  const [sheets, setSheets] = useState(savedSheets);
  const [month, setMonth] = useState<Month | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [kind, setKind] = useState<Kind>('expense');
  const [filter, setFilter] = useState<Filter | null>(null);
  const [form, setForm] = useState<{ original: Entry | null } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const backend = useMemo(() => (demo ? createDemoBackend() : googleBackend), [demo]);

  useEffect(() => {
    if (googleReady) prepareGoogle().catch(() => {});
  }, []);
  useEffect(() => {
    // Braces matter: some browsers return a promise here, which React would call as a cleanup.
    window.scrollTo(0, 0);
  }, [tab, month?.workbook.id]);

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

  const open = (file: PickedFile) =>
    run(async () => {
      const next = parseMonth(await googleBackend.load(file.id));
      setSheets(rememberSheets([{ id: file.id, name: next.workbook.title }]));
      setMonth(next);
      setFilter(null);
      setChoosing(false);
    });

  const pick = () =>
    run(async () => {
      const files = await pickSheets();
      if (!files.length) return;
      setSheets(rememberSheets(files));
      if (files.length === 1) await open(files[0]);
    });

  const connect = () =>
    run(async () => {
      await signIn();
      setSignedIn(true);
      const current = month?.workbook.id ?? sheets[0]?.id;
      const file = sheets.find((s) => s.id === current);
      if (file) await open(file);
    });

  const refresh = () =>
    month && run(async () => setMonth(parseMonth(await backend.load(month.workbook.id))));

  async function save(entryKind: Kind, draft: Draft) {
    const original = form?.original;
    try {
      const next = await saveEntry(
        backend, month!.workbook.id, original ? { original, draft } : { kind: entryKind, draft },
      );
      setMonth(next);
      setForm(null);
      if (!original) setFilter(null);
      toaster.create({ title: original ? 'Changes saved' : `${entryKind === 'expense' ? 'Expense' : 'Income'} added` });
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
    if (!demo) signOut();
    setDemo(false);
    setSignedIn(false);
    setMonth(null);
    setChoosing(false);
    setTab('home');
  }

  async function startDemo() {
    const sample = createDemoBackend();
    setMonth(parseMonth(await sample.load('demo')));
    setDemo(true);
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
              <Button size="xl" borderRadius="xl" loading={busy} loadingText="Opening…" onClick={pick}>Choose a monthly sheet</Button>
              <SheetList sheets={sheets} disabled={busy} onOpen={open} />
            </>
          )}
          <Button size="xl" borderRadius="xl" variant={googleReady ? 'outline' : 'solid'} onClick={startDemo}>Try it with sample data</Button>
        </Stack>
      </Box>
    );
  }

  const expired = !demo && !signedIn;
  return (
    <Container maxW="35rem" px="5" pb="calc(7rem + env(safe-area-inset-bottom))">
      <Flex as="header" position="sticky" top="0" zIndex="docked" bg="bg.subtle" mx="-5" px="5" pt="calc(0.5rem + env(safe-area-inset-top))" pb="2" align="center" justify="space-between" gap="2">
        <Button variant="ghost" size="lg" ms="-2" px="2" minW="0" flexShrink="1" fontSize="lg" fontWeight="700" aria-label={`${month.workbook.title}, change month`} onClick={() => setChoosing(true)}>
          <Image src="./art/Litchi_Transparent_Small.png" alt="" h="9" />
          <Text truncate>{month.workbook.title}</Text>
          <ChevronDown />
        </Button>
        <HStack gap="0" me="-3">
          <IconButton aria-label="Refresh" variant="ghost" size="lg" loading={busy} onClick={refresh}><RefreshCw /></IconButton>
          <ThemeToggle />
        </HStack>
      </Flex>

      <Stack as="main" gap="5">
        {demo && <Text bg="bg.muted" borderRadius="xl" px="4" py="2" fontSize="sm">Sample data. Changes disappear when you close the app.</Text>}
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
            onOpen={(original) => setForm({ original })}
            onSeeAll={() => { setKind('expense'); setFilter(null); setTab('entries'); }}
          />
        )}
        {tab === 'entries' && (
          <Entries
            month={month}
            kind={kind}
            filter={filter}
            onKind={(next) => { setKind(next); setFilter(null); }}
            onClearFilter={() => setFilter(null)}
            onOpen={(original) => setForm({ original })}
          />
        )}
        {tab === 'charts' && <Charts month={month} onFilter={(k, f) => { setKind(k); setFilter(f); setTab('entries'); }} />}
      </Stack>

      <Grid
        as="nav"
        aria-label="Main"
        templateColumns="repeat(3, 1fr) 1.3fr"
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
        <Button size="xl" borderRadius="xl" onClick={() => setForm({ original: null })}><Plus /> Add</Button>
      </Grid>

      {form && (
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
              {!demo && <SheetList sheets={sheets} current={month.workbook.id} disabled={busy} onOpen={open} />}
              {!demo && <Button size="xl" borderRadius="xl" loading={busy} onClick={pick}>Find a sheet in Google Drive</Button>}
              <Button size="xl" borderRadius="xl" variant="outline" onClick={leave}>{demo ? 'Leave sample data' : 'Sign out'}</Button>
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

function SheetList({ sheets, current, disabled, onOpen }: {
  sheets: PickedFile[]; current?: string; disabled: boolean; onOpen: (file: PickedFile) => void;
}) {
  if (!sheets.length) return null;
  return (
    <Stack as="ul" gap="2" listStyleType="none">
      {sheets.map((file) => (
        <chakra.li key={file.id}>
          <Button w="full" size="xl" borderRadius="xl" justifyContent="flex-start" variant={file.id === current ? 'subtle' : 'ghost'} disabled={disabled} aria-current={file.id === current || undefined} onClick={() => onOpen(file)}>
            <Text truncate>{file.name}</Text>
          </Button>
        </chakra.li>
      ))}
    </Stack>
  );
}
