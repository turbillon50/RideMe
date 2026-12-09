'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth, useClerk } from '@clerk/nextjs';
import { MARCA } from '@/lib/marca';

export default function EliminarCuentaPage() {
  const { isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const [paso, setPaso] = useState<'inicio' | 'confirmar' | 'borrando' | 'listo' | 'error'>('inicio');
  const [texto, setTexto] = useState('');

  const borrar = async () => {
    setPaso('borrando');
    try {
      const r = await fetch('/api/me', { method: 'DELETE' });
      if (!r.ok) throw new Error();
      try { localStorage.clear(); } catch {}
      setPaso('listo');
      setTimeout(() => signOut({ redirectUrl: '/' }), 2500);
    } catch { setPaso('error'); }
  };

  return (
    <main className="mx-auto max-w-xl px-5 pb-24 text-[var(--ink)]" style={{ paddingTop: "calc(env(safe-area-inset-top) + 14px)" }}>
      <Link href="/" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/10 px-4 text-sm font-semibold text-[var(--ink)]">← {MARCA.app}</Link>
      <h1 className="mt-6 font-display text-3xl font-bold">Eliminar mi cuenta</h1>
      <p className="mt-4 leading-relaxed text-[var(--muted)]">
        Al eliminar tu cuenta borramos tu nombre, correo, teléfono, foto, direcciones guardadas, contacto de confianza y dispositivos para avisos, y cerramos tu sesión en todos lados. Si eres conductor, también tus documentos y tu ubicación.
      </p>
      <p className="mt-3 leading-relaxed text-[var(--muted)]">
        Los registros de viajes y pagos se conservan sin datos que te identifiquen, solo por lo que exige la ley. Si tienes un viaje en curso se cancela. Esta acción no se puede deshacer.
      </p>

      {!isSignedIn && (
        <div className="mt-8 rounded-2xl border border-[rgba(198,244,50,0.25)] p-5">
          <p className="font-semibold">Entra a tu cuenta para eliminarla</p>
          <p className="mt-1 text-sm text-[var(--muted)]">También puedes pedirlo escribiendo a {MARCA.correoPrivacidad} desde el correo de tu cuenta.</p>
          <Link href="/sign-in?redirect_url=/eliminar-cuenta" className="mt-4 inline-flex rounded-xl bg-[#C6F432] px-5 py-3 font-bold text-[#0B1100]">Entrar</Link>
        </div>
      )}

      {isSignedIn && paso === 'inicio' && (
        <button onClick={() => setPaso('confirmar')} className="mt-8 w-full rounded-xl border border-red-500/50 px-5 py-4 font-bold text-red-400">Quiero eliminar mi cuenta</button>
      )}
      {isSignedIn && paso === 'confirmar' && (
        <div className="mt-8 rounded-2xl border border-red-500/40 p-5">
          <p className="font-semibold">Escribe ELIMINAR para confirmar</p>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} className="mt-3 w-full rounded-xl border border-[rgba(198,244,50,0.25)] bg-transparent px-4 py-3 outline-none" placeholder="ELIMINAR" autoCapitalize="characters" />
          <div className="mt-4 flex gap-3">
            <button onClick={() => setPaso('inicio')} className="flex-1 rounded-xl border border-[rgba(198,244,50,0.25)] py-3 text-[var(--muted)]">Cancelar</button>
            <button onClick={borrar} disabled={texto.trim().toUpperCase() !== 'ELIMINAR'} data-haptic="aviso" className="flex-1 rounded-xl bg-red-500 py-3 font-bold text-white disabled:opacity-40">Eliminar para siempre</button>
          </div>
        </div>
      )}
      {paso === 'borrando' && <p className="mt-8 text-[var(--muted)]">Eliminando tu cuenta…</p>}
      {paso === 'listo' && <p className="mt-8 font-semibold text-[#C6F432]">Tu cuenta fue eliminada. Gracias por haber usado {MARCA.app}.</p>}
      {paso === 'error' && <p className="mt-8 text-red-400">No se pudo eliminar. Intenta de nuevo o escríbenos a {MARCA.correoSoporte}.</p>}
    </main>
  );
}
