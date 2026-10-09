import { Card, CardContent, Spinner } from '@project/ui';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-0">
        <Spinner label={label} showLabel />
      </CardContent>
    </Card>
  );
}
