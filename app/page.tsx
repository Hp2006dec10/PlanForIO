import { getSessionUser } from '@/lib/dal';
import LandingHero from './components/LandingHero';

export default async function HomePage() {
  const user = await getSessionUser();
  return <LandingHero isSignedIn={Boolean(user)} />;
}
