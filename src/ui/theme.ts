import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const mode = (light: string, dark: string) => ({ value: { _light: light, _dark: dark } });

/** Pastel pinks around the Litchi logo. The dark brown is the logo's outline. */
export const system = createSystem(
  defaultConfig,
  defineConfig({
    globalCss: {
      // No sideways overscroll, so a page swipe isn't also the browser's back gesture.
      html: { colorPalette: 'litchi', overscrollBehaviorX: 'none' },
      // The slide between pages must not make the document scroll sideways.
      '#root': { overflowX: 'clip' },
      body: { bg: 'bg.subtle', color: 'fg', minHeight: '100dvh' },
      'button, input, select': { WebkitTapHighlightColor: 'transparent' },
    },
    theme: {
      semanticTokens: {
        colors: {
          bg: {
            DEFAULT: mode('#ffffff', '#2c1e23'),
            subtle: mode('#fff3f6', '#1f1418'),
            muted: mode('#ffe6ec', '#3c2830'),
            panel: mode('#ffffff', '#2c1e23'),
          },
          fg: {
            DEFAULT: mode('#3b1219', '#fdeef1'),
            muted: mode('#7d525c', '#d3b0b9'),
          },
          border: { DEFAULT: mode('#fad5de', '#4d343d') },
          income: mode('#3c6b1f', '#a9d98a'),
          litchi: {
            solid: mode('#f9b1c2', '#f4a6b9'),
            contrast: mode('#3b1219', '#3b1219'),
            fg: mode('#b02a50', '#ffb9c9'),
            subtle: mode('#ffe6ec', '#452b35'),
            muted: mode('#ffd3dd', '#573743'),
            emphasized: mode('#fcc1cf', '#6b4351'),
            focusRing: mode('#d14c72', '#ffb9c9'),
            border: mode('#f9b1c2', '#6b4351'),
          },
        },
      },
    },
  }),
);
