import { ChakraProvider } from '@chakra-ui/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { ColorModeProvider } from './ui/color-mode';
import { system } from './ui/theme';
import { AppToaster } from './ui/toaster';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ColorModeProvider>
      <ChakraProvider value={system}>
        <App />
        <AppToaster />
      </ChakraProvider>
    </ColorModeProvider>
  </StrictMode>,
);
