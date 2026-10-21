import { AdminLoginForm } from '../../features/auth/components/admin-login-form';
import { AuthShowcase } from '../../features/auth/components/auth-showcase';

export const metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="auth-split">
      <AuthShowcase />
      <main className="cue-canvas grid place-items-center px-5 py-12">
        <div className="cue-aurora lg:hidden" aria-hidden="true">
          <span />
        </div>
        <AdminLoginForm returnPath={params.next} />
      </main>
    </div>
  );
}
