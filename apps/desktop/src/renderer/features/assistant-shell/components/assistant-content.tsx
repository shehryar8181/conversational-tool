import { Alert, AlertDescription, AlertTitle, Card, CardContent, Stack } from '@project/ui';

import type { AssistantShellState } from '../types/shell-state.js';
import { AssistantEmptyState } from './assistant-empty-state.js';

export interface AssistantContentProps {
  readonly state: AssistantShellState;
}

export function AssistantContent({ state }: AssistantContentProps) {
  return (
    <main className="flex flex-1 flex-col gap-3 overflow-auto p-3">
      {state.phase === 'INITIALIZING' ? (
        <Card>
          <CardContent className="py-8">
            <p className="text-center text-sm text-muted-foreground" role="status">
              Starting assistant shell…
            </p>
          </CardContent>
        </Card>
      ) : null}

      {state.errorMessage ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Window operation issue</AlertTitle>
          <AlertDescription>{state.errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {state.phase !== 'INITIALIZING' ? (
        <Stack gap="md">
          <AssistantEmptyState />
          {state.windowState ? (
            <Card>
              <CardContent className="py-3">
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <div>
                    <dt className="font-medium text-foreground">Always on top</dt>
                    <dd>{state.windowState.isAlwaysOnTop ? 'On' : 'Off'}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-foreground">Size</dt>
                    <dd>
                      {state.windowState.width}×{state.windowState.height}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ) : null}
        </Stack>
      ) : null}
    </main>
  );
}
