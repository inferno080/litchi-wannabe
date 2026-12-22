import { IconButton } from '@chakra-ui/react';
import { Moon, Sun } from 'lucide-react';
import { ThemeProvider, useTheme } from 'next-themes';
import type { PropsWithChildren } from 'react';

export function ColorModeProvider({ children }: PropsWithChildren) {
  return <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>{children}</ThemeProvider>;
}

export function useColorMode() {
  const { resolvedTheme, setTheme } = useTheme();
  const colorMode: 'dark' | 'light' = resolvedTheme === 'dark' ? 'dark' : 'light';
  return { colorMode, toggleColorMode: () => setTheme(colorMode === 'dark' ? 'light' : 'dark') };
}

export function ThemeToggle() {
  const { colorMode, toggleColorMode } = useColorMode();
  return (
    <IconButton aria-label="Toggle theme" variant="ghost" size="lg" onClick={toggleColorMode}>
      {colorMode === 'light' ? <Sun /> : <Moon />}
    </IconButton>
  );
}
