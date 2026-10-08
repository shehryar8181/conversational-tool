import { Stack } from '@project/ui';

export function App() {
  const appName =
    typeof window !== 'undefined' && window.desktopBridge
      ? window.desktopBridge.getAppName()
      : 'Conversational Tool Desktop';
  const status =
    typeof window !== 'undefined' && window.desktopBridge
      ? window.desktopBridge.getFoundationStatus()
      : 'ready';

  return (
    <main>
      <Stack gap={12}>
        <h1>{appName}</h1>
        <p>Electron foundation is {status}. Renderer has no Node.js integration.</p>
      </Stack>
    </main>
  );
}
