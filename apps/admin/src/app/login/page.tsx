import { AdminLoginForm } from '../../features/auth/components/admin-login-form';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="public-shell">
      <AdminLoginForm returnPath={params.next} />
    </main>
  );
}
