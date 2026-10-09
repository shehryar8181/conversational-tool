import type { ReactNode } from 'react';

import { EmptyState as UiEmptyState } from '@project/ui';

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <UiEmptyState title={title} description={children} />;
}
