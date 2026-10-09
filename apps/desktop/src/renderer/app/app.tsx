import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Stack } from '@project/ui';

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
    <main className="mx-auto max-w-lg p-6">
      <Stack gap="md">
        <Card>
          <CardHeader>
            <CardTitle>{appName}</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <p className="text-sm text-muted-foreground">
                Electron foundation is {status}. Renderer has no Node.js integration.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">@project/ui</Badge>
                <Badge variant="outline">Foundation {status}</Badge>
              </div>
              <Button type="button" variant="outline" disabled>
                Shared UI loaded
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </main>
  );
}
