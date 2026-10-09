import { PublicHeader } from '../../../components/navigation/public-header';
import { LoginForm } from '../../../features/auth/components/login-form';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="public-shell">
      <PublicHeader />
      <LoginForm returnPath={params.next} />
    </div>
  );
}
