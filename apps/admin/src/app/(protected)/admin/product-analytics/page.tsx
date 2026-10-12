import { Suspense } from 'react';

import { LoadingState } from '../../../../components/feedback/loading-state';
import { ProductAnalyticsDashboard } from '../../../../features/analytics/components/product-analytics-dashboard';

export const dynamic = 'force-dynamic';

export default function AdminProductAnalyticsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading product analytics…" />}>
      <ProductAnalyticsDashboard />
    </Suspense>
  );
}
