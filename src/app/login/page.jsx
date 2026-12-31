import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LoginForm from '../../components/LoginForm';
import { AUTH_SESSION_COOKIE, readSessionClaims } from '../../lib/authServer';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const cookieStore = await cookies();
  const claims = readSessionClaims(cookieStore.get(AUTH_SESSION_COOKIE)?.value);
  if (claims) {
    redirect('/dashboard');
  }
  return <LoginForm />;
}