import { PublicHeader } from '../../../components/navigation/public-header';
import { ResetPasswordForm } from '../../../features/auth/components/reset-password-form';

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="public-shell">
      <PublicHeader />
      <ResetPasswordForm token={params.token ?? null} />
    </div>
  );
}
