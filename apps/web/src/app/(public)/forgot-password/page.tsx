import { PublicHeader } from '../../../components/navigation/public-header';
import { ForgotPasswordForm } from '../../../features/auth/components/forgot-password-form';

export default function ForgotPasswordPage() {
  return (
    <div className="public-shell">
      <PublicHeader />
      <ForgotPasswordForm />
    </div>
  );
}
