import { Suspense } from 'react';
import { Entrada } from '@/components/auth/Entrada';

export const metadata = { title: 'Entrar · RideMe' };

export default function SignInPage() {
  return <Suspense fallback={null}><Entrada modo="entrar" /></Suspense>;
}
