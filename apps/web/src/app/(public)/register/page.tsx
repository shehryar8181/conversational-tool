import { RegisterForm } from '../../../features/auth/components/register-form';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return <RegisterForm returnPath={params.next} />;
}
