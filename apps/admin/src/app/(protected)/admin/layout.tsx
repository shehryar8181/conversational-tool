import type { ReactNode } from 'react';

import { ProtectedAdminShell } from '../../../components/navigation/protected-admin-shell';

export const dynamic = 'force-dynamic';

export default function AdminProtectedLayout({ children }: { children: ReactNode }) {
  return <ProtectedAdminShell>{children}</ProtectedAdminShell>;
}
