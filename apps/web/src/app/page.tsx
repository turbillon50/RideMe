import { redirect } from 'next/navigation';
// La app abre como app (Luis, 8-dic-2026): splash y directo al mapa. La página de presentación vive en /conoce.
export default function Inicio() { redirect('/app'); }
