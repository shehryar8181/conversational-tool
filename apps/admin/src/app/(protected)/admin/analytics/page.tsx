import { Suspense } from 'react';

import { LoadingState } from '../../../../components/feedback/loading-state';
import { UsageAnalyticsDashboard } from '../../../../features/analytics/components/usage-analytics-dashboard';

export const dynamic = 'force-dynamic';

export default function AdminAnalyticsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading AI usage analytics…" />}>
      <UsageAnalyticsDashboard />
    </Suspense>
  );
}
