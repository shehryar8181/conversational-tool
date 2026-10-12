import { SupportDiagnosticsPage } from '../../../../../features/support/components/support-diagnostics-page';

export const dynamic = 'force-dynamic';

export default async function AdminSupportUserPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <SupportDiagnosticsPage userId={userId} />;
}
