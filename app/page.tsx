import { getSessionUser } from '@/lib/dal';
import { redirect } from 'next/navigation';
import LandingHero from './components/LandingHero';

export default async function HomePage() {
  // If user has a valid active session, redirect them directly to the dashboard
  const user = await getSessionUser();
  if (user) {
    redirect('/dashboard');
  }

  return <LandingHero />;
}
