import { PublicHeader } from '../../../components/navigation/public-header';
import { VerifyEmailPanel } from '../../../features/auth/components/verify-email-panel';

export default function VerifyEmailPage() {
  return (
    <div className="public-shell">
      <PublicHeader />
      <VerifyEmailPanel />
    </div>
  );
}
