import { Spinner } from '@project/ui';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return <Spinner label={label} showLabel />;
}
