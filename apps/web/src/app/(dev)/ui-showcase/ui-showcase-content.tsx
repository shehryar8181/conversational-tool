'use client';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Stack,
  useTheme,
} from '@project/ui';

export function UiShowcaseContent() {
  const { theme, setTheme, resolvedTheme } = useTheme();

  return (
    <div className="page-shell">
      <Stack gap="lg">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">UI showcase</h1>
          <p className="text-sm text-muted-foreground">
            Development-only preview of shared @project/ui primitives. Theme: {theme} (resolved{' '}
            {resolvedTheme}).
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={theme === 'light' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTheme('light')}
            >
              Light
            </Button>
            <Button
              type="button"
              variant={theme === 'dark' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTheme('dark')}
            >
              Dark
            </Button>
            <Button
              type="button"
              variant={theme === 'system' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTheme('system')}
            >
              System
            </Button>
          </div>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Buttons</CardTitle>
            <CardDescription>Primary, outline, and destructive variants.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Button type="button">Default</Button>
              <Button type="button" variant="outline">
                Outline
              </Button>
              <Button type="button" variant="destructive">
                Destructive
              </Button>
              <Button type="button" variant="secondary">
                Secondary
              </Button>
              <Button type="button" variant="ghost">
                Ghost
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Input & badges</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <Input placeholder="Sample text field" aria-label="Sample input" />
              <div className="flex flex-wrap gap-2">
                <Badge>Default</Badge>
                <Badge variant="secondary">Secondary</Badge>
                <Badge variant="outline">Outline</Badge>
                <Badge variant="destructive">Destructive</Badge>
              </div>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <Alert>
                <AlertTitle>Neutral alert</AlertTitle>
                <AlertDescription>Static copy for layout verification only.</AlertDescription>
              </Alert>
              <Alert variant="destructive">
                <AlertTitle>Destructive alert</AlertTitle>
                <AlertDescription>Synthetic error-style messaging.</AlertDescription>
              </Alert>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </div>
  );
}
