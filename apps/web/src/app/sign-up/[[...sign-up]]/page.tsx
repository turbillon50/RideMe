import { Suspense } from 'react';
import { Entrada } from '@/components/auth/Entrada';

export const metadata = { title: 'Crear cuenta · RideMe' };

export default function SignUpPage() {
  return <Suspense fallback={null}><Entrada modo="crear" /></Suspense>;
}
