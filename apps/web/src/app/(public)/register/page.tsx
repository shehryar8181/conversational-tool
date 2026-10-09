import { PublicHeader } from '../../../components/navigation/public-header';
import { RegisterForm } from '../../../features/auth/components/register-form';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="public-shell">
      <PublicHeader />
      <RegisterForm returnPath={params.next} />
    </div>
  );
}
