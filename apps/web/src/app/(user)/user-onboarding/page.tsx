import { redirect } from 'next/navigation';
// Pasajero = modo "sin fricción" de la Ley del Onboarding: entra y usa el mapa; nada antes.
export default function UserOnboarding() { redirect('/app'); }
