import { ThemeProvider } from '@project/ui';

import { AssistantShell } from '../features/assistant-shell/components/assistant-shell.js';

export function App() {
  return (
    <ThemeProvider defaultTheme="system" enableStorage storageKey="desktop-ui-theme">
      <AssistantShell />
    </ThemeProvider>
  );
}
