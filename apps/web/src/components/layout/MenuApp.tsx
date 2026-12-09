'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth, useUser, useClerk } from '@clerk/nextjs';
import { LogoMark } from '@/components/Logo';
import { MARCA } from '@/lib/marca';

// Ley de la Casa: hamburguesa en una esquina, el usuario (nombre/foto o "Entrar") en la otra.
const C = { bg: '#000000', line: 'rgba(198,244,50,0.18)', lima: '#C6F432', text: '#FFFFFF', muted:'#C4CEBC', ink: '#0B1100' };
const I = ({ d }: { d: string }) => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

export function BotonUsuario() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  // La foto que la persona subió en su perfil de RideMe manda sobre la de Clerk.
  const [fotoApp, setFotoApp] = useState<string | null>(null);
  useEffect(() => {
    if (!isSignedIn) return;
    try { const g = sessionStorage.getItem('rideme-foto'); if (g) setFotoApp(g); } catch {}
    fetch('/api/user/profile').then(r => r.json()).then(d => { const u = d?.user?.avatar_url; if (u) { setFotoApp(u); try { sessionStorage.setItem('rideme-foto', u); } catch {} } }).catch(() => {});
  }, [isSignedIn]);
  if (!isLoaded) return <div style={{ width: 46, height: 46 }} />;
  if (!isSignedIn) return (
    <Link href="/sign-in?redirect_url=/app" data-haptic="toque" className="surface-glass backdrop-blur-xl" style={{ display: 'inline-flex', alignItems: 'center', height: 40, padding: '0 14px', borderRadius: 14, border: '1px solid var(--border)', color: C.text, fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>Entrar</Link>
  );
  const ini = (user?.firstName?.[0] || user?.primaryEmailAddress?.emailAddress?.[0] || '?').toUpperCase();
  const clerkFoto = user?.hasImage ? user.imageUrl : null;
  const foto = fotoApp || clerkFoto;
  return (
    <Link href="/app/profile" aria-label="Mi perfil" data-haptic="toque" className="rm-avatar">
      {foto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={foto} alt="" /> : <span>{ini}</span>}
    </Link>
  );
}

export function MenuApp() {
  const [abierto, setAbierto] = useState(false);
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  useEffect(() => { document.body.style.overflow = abierto ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [abierto]);

  const items: { href: string; t: string; d: string; priv?: boolean }[] = [
    { href: '/app', t: 'Pedir un viaje', d: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
    { href: '/app/schedule', t: 'Programar viaje', d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2', priv: true },
    { href: '/app/history', t: 'Mis viajes', d: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2', priv: true },
    { href: '/app/profile', t: 'Mi cuenta y pagos', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0', priv: true },
    { href: '/ayuda', t: 'Ayuda y soporte', d: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM9 10.5h.01M12 10.5h.01M15 10.5h.01' },
  ];

  return (
    <>
      <button aria-label="Abrir menú" onClick={() => setAbierto(true)} className="rm-orb"
        style={{ width: 46, height: 46 }}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
      </button>
      {abierto && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300 }}>
          <div onClick={() => setAbierto(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.55)', animation: 'rmFade .2s ease' }} />
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '82%', maxWidth: 320, background: C.bg, borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top)', animation: 'rmCajon .24s cubic-bezier(.2,.8,.2,1)', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 18px 16px', borderBottom: `1px solid ${C.line}` }}>
              <LogoMark size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, color: C.text, fontWeight: 800, fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{isSignedIn ? (user?.firstName || user?.fullName || 'Hola') : MARCA.app}</p>
                <p style={{ margin: 0, color: C.muted, fontSize: 12 }}>{isSignedIn ? (user?.primaryEmailAddress?.emailAddress || '') : 'Viajes al precio que propones'}</p>
              </div>
              <button aria-label="Cerrar menú" onClick={() => setAbierto(false)} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 26, cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>

            {!isSignedIn && (
              <div style={{ padding: 16, display: 'grid', gap: 8, borderBottom: `1px solid ${C.line}` }}>
                <Link href="/sign-up?redirect_url=/bienvenida" onClick={() => setAbierto(false)} style={{ textAlign: 'center', padding: '13px 0', borderRadius: 12, background: C.lima, color: C.ink, fontWeight: 800, textDecoration: 'none' }}>Crear cuenta</Link>
                <Link href="/sign-in?redirect_url=/app" onClick={() => setAbierto(false)} style={{ textAlign: 'center', padding: '12px 0', borderRadius: 12, border: `1px solid ${C.line}`, color: C.text, fontWeight: 700, textDecoration: 'none' }}>Ya tengo cuenta</Link>
              </div>
            )}

            <nav style={{ padding: '10px 10px', display: 'grid', gap: 2 }}>
              {items.filter(i => isSignedIn || !i.priv).map(i => (
                <Link key={i.href} href={i.href} onClick={() => setAbierto(false)} data-haptic="toque" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 12px', borderRadius: 12, color: C.text, textDecoration: 'none', fontSize: 15, fontWeight: 600 }}><I d={i.d} />{i.t}</Link>
              ))}
            </nav>

            <div style={{ margin: '6px 16px', padding: 16, borderRadius: 16, background: 'linear-gradient(135deg, rgba(198,244,50,.16), rgba(228,245,58,.06))', border: `1px solid ${C.line}` }}>
              <p style={{ margin: 0, color: C.text, fontWeight: 800 }}>¿Tienes auto?</p>
              <p style={{ margin: '4px 0 12px', color: C.muted, fontSize: 13, lineHeight: 1.4 }}>Maneja con {MARCA.app}. El precio del viaje es tuyo completo.</p>
              <Link href="/driver/onboarding" onClick={() => setAbierto(false)} style={{ display: 'inline-flex', padding: '10px 16px', borderRadius: 10, background: C.lima, color: C.ink, fontWeight: 800, fontSize: 13, textDecoration: 'none' }}>Quiero manejar</Link>
            </div>

            <div style={{ marginTop: 'auto', padding: '14px 18px calc(18px + env(safe-area-inset-bottom))', borderTop: `1px solid ${C.line}`, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <Link href="/terminos" style={{ color: C.muted, fontSize: 12 }}>Términos</Link>
                <Link href="/privacidad" style={{ color: C.muted, fontSize: 12 }}>Privacidad</Link>
                <Link href="/conoce" style={{ color: C.muted, fontSize: 12 }}>Conoce {MARCA.app}</Link>
              </div>
              {isSignedIn && <button onClick={() => signOut({ redirectUrl: '/app' })} style={{ textAlign: 'left', background: 'none', border: 'none', color: C.muted, fontSize: 13, padding: 0, cursor: 'pointer' }}>Cerrar sesión</button>}
            </div>
          </div>
          <style dangerouslySetInnerHTML={{ __html: `@keyframes rmCajon{from{transform:translateX(-100%)}to{transform:none}}@keyframes rmFade{from{opacity:0}to{opacity:1}}` }} />
        </div>
      )}
    </>
  );
}
