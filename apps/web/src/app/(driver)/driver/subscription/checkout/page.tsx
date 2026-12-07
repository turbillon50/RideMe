import { redirect } from 'next/navigation';
// El plan del conductor se paga a su operador; el estado de cuenta vive en /driver/subscription.
export default function Checkout() { redirect('/driver/subscription'); }
