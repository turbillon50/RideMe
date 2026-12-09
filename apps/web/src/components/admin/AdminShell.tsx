'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoMark } from '@/components/Logo';

// Panel de control: en computadora, menú lateral fijo; en celular, barra arriba y menú plegable (cajón).
const NAV = [
  { href: '/admin', label: 'Centro', d: 'M3 12h4l3-8 4 16 3-8h4' },
  { href: '/admin/rides', label: 'Viajes', d: 'M5 17h14M6 17l1.5-6h9L18 17M8 11l1-4h6l1 4M7 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2z' },
  { href: '/admin/drivers', label: 'Conductores', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0' },
  { href: '/admin/cuotas', label: 'Cuotas', d: 'M3 7h18v10H3zM7 12h.01M17 12h.01M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
  { href: '/admin/users', label: 'Usuarios', d: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-6 10a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6M21 21a5 5 0 0 0-4-4.9' },
  { href: '/admin/invitations', label: 'Invitaciones', d: 'M4 6h16v12H4zM4 7l8 6 8-6' },
  { href: '/admin/support', label: 'Soporte', d: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z' },
  { href: '/admin/aliados', label: 'Aliados', d: 'M8 12l3 3 5-6M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' },
  { href: '/admin/branding', label: 'Marca', d: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-7.8-9-7.8zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01' },
  { href: '/admin/intelligence', label: 'Inteligencia', d: 'M4 19V9m5 10V5m5 14v-7m5 7V3' },
];

const Icono = ({ d }: { d: string }) => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d={d} /></svg>;

function Menu({ ruta, onIr }: { ruta: string; onIr?: () => void }) {
  return (
    <nav style={{ display: 'grid', gap: 2 }}>
      {NAV.map(n => {
        const activo = n.href === '/admin' ? ruta === '/admin' : ruta.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={onIr} data-haptic="toque"
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 10, fontSize: 14, fontWeight: activo ? 700 : 500, textDecoration: 'none',
              color: activo ? '#0B1100' : '#C9D2C4', background: activo ? '#C6F432' : 'transparent', transition: 'background .15s' }}>
            <Icono d={n.d} />{n.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const ruta = usePathname() || '/admin';
  const [abierto, setAbierto] = useState(false);
  useEffect(() => { setAbierto(false); }, [ruta]);
  useEffect(() => { document.body.style.overflow = abierto ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [abierto]);
  const actual = NAV.find(n => (n.href === '/admin' ? ruta === '/admin' : ruta.startsWith(n.href)))?.label ?? 'Panel';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#060705', color: '#FFFFFF' }}>
      <aside className="hidden md:flex" style={{ width: 220, flexShrink: 0, borderRight: '1px solid rgba(198,244,50,0.18)', background: '#000000', flexDirection: 'column', padding: '16px 10px', gap: 12, position: 'sticky', top: 0, height: '100vh' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px 14px', borderBottom: '1px solid rgba(198,244,50,0.18)' }}>
          <LogoMark size={28} />
          <div><p style={{ margin: 0, fontWeight: 800, fontSize: 15 }}>RideMe</p><p style={{ margin: 0, fontSize: 10, color: '#C4CEBC', letterSpacing: '.14em', textTransform: 'uppercase' }}>Panel de control</p></div>
        </div>
        <Menu ruta={ruta} />
      </aside>

      <div style={{ flex: 1, minWidth: 0 }}>
        <header className="md:hidden" style={{ position: 'sticky', top: 0, zIndex: 40, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', paddingTop: 'calc(10px + env(safe-area-inset-top))', background: 'rgba(11,14,10,.92)', backdropFilter: 'blur(10px)', borderBottom: '1px solid rgba(198,244,50,0.18)' }}>
          <button aria-label="Abrir menú" onClick={() => setAbierto(true)} style={{ width: 40, height: 40, borderRadius: 12, border: '1px solid rgba(198,244,50,0.25)', background: '#0A0A0A', color: '#FFFFFF', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
          </button>
          <LogoMark size={24} />
          <p style={{ margin: 0, fontWeight: 800, fontSize: 16, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{actual}</p>
        </header>

        {abierto && (
          <div className="md:hidden" style={{ position: 'fixed', inset: 0, zIndex: 50 }}>
            <div onClick={() => setAbierto(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.55)', animation: 'rmFade .2s ease' }} />
            <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '78%', maxWidth: 300, background: '#000000', borderRight: '1px solid rgba(198,244,50,0.2)', padding: '16px 12px', paddingTop: 'calc(16px + env(safe-area-inset-top))', display: 'flex', flexDirection: 'column', gap: 14, animation: 'rmCajon .24s cubic-bezier(.2,.8,.2,1)', overflowY: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px 12px', borderBottom: '1px solid rgba(198,244,50,0.18)' }}>
                <LogoMark size={28} />
                <p style={{ margin: 0, fontWeight: 800, flex: 1 }}>Panel de control</p>
                <button aria-label="Cerrar menú" onClick={() => setAbierto(false)} style={{ background: 'none', border: 'none', color: '#C4CEBC', fontSize: 24, cursor: 'pointer', lineHeight: 1 }}>×</button>
              </div>
              <Menu ruta={ruta} onIr={() => setAbierto(false)} />
            </div>
          </div>
        )}
        <style dangerouslySetInnerHTML={{ __html: `@keyframes rmCajon{from{transform:translateX(-100%)}to{transform:none}}@keyframes rmFade{from{opacity:0}to{opacity:1}}` }} />
        <div style={{ overflowX: 'hidden' }}>{children}</div>
      </div>
    </div>
  );
}
