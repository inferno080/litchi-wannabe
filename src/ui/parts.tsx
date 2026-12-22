import { Alert, Button, CloseButton, Drawer, HStack, Portal } from '@chakra-ui/react';
import type { ReactNode } from 'react';

/** Underlined tabs, as on Litchi's sign-in page. */
export function Switcher<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <HStack role="group" aria-label={label} borderBottomWidth="1px" gap="0">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Button
            key={option.value}
            flex="1"
            size="lg"
            variant="plain"
            aria-pressed={active}
            color={active ? 'fg' : 'fg.muted'}
            borderRadius="0"
            borderWidth="0"
            borderBottomWidth="3px"
            borderColor={active ? 'litchi.solid' : 'transparent'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        );
      })}
    </HStack>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Drawer.Root open placement="bottom" onOpenChange={(event) => !event.open && onClose()}>
      <Portal>
        <Drawer.Backdrop />
        <Drawer.Positioner>
          <Drawer.Content maxW="35rem" mx="auto" maxH="94dvh" borderTopRadius="3xl">
            <Drawer.Header pt="4" pb="2" px="5">
              <Drawer.Title fontSize="xl">{title}</Drawer.Title>
            </Drawer.Header>
            <Drawer.CloseTrigger asChild top="2" insetEnd="3">
              <CloseButton size="lg" />
            </Drawer.CloseTrigger>
            {children}
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <Alert.Root status="error" borderRadius="xl">
      <Alert.Indicator />
      <Alert.Title>{children}</Alert.Title>
    </Alert.Root>
  );
}
