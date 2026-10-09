import { PublicHeader } from '../components/navigation/public-header';
import { HomeEntry } from '../features/auth/components/home-entry';

export default function HomePage() {
  return (
    <div className="public-shell">
      <PublicHeader />
      <HomeEntry />
    </div>
  );
}
