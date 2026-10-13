'use client';

import { useEffect, useState } from 'react';

/** True only after the client component has mounted (React handlers are attached). */
export function useClientHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}
