import type { ReactNode } from 'react';

import { ProtectedAppShell } from '../../../components/navigation/protected-app-shell';

export const dynamic = 'force-dynamic';

export default function ApplicationLayout({ children }: { children: ReactNode }) {
  return <ProtectedAppShell>{children}</ProtectedAppShell>;
}
