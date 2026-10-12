'use client';

import { createContext, useContext, type ReactNode } from 'react';

import type { AdminMeData } from '../services/admin-me-service';

const AdminMeContext = createContext<AdminMeData | null>(null);

export function AdminMeProvider({
  value,
  children,
}: {
  value: AdminMeData;
  children: ReactNode;
}) {
  return <AdminMeContext.Provider value={value}>{children}</AdminMeContext.Provider>;
}

export function useAdminMe(): AdminMeData {
  const value = useContext(AdminMeContext);
  if (!value) {
    throw new Error('useAdminMe must be used within AdminMeProvider.');
  }
  return value;
}

export function useOptionalAdminMe(): AdminMeData | null {
  return useContext(AdminMeContext);
}
