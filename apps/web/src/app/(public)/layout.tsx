import type { ReactNode } from 'react';

import { PublicHeader } from '../../components/navigation/public-header';
import { AuthShowcase } from '../../features/auth/components/auth-showcase';
import { PRODUCT_NAME } from '../../features/marketing/content/product-claims';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="cue-canvas auth-split">
      <div className="cue-aurora lg:hidden" aria-hidden="true">
        <span />
      </div>
      <div className="auth-panel">
        <PublicHeader />
        <main className="auth-panel__body cue-rise">{children}</main>
        <p className="text-center text-xs text-muted-foreground">
          {PRODUCT_NAME} never speaks or sends messages on your behalf.
        </p>
      </div>
      <AuthShowcase />
    </div>
  );
}
