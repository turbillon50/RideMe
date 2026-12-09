'use client';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { haptic, hapticosActivos, setHapticos } from '@/lib/haptics';
import { TAMANOS, aplicarLetra, letraGuardada } from '@/components/Letra';
import { sensoresActivos, setSensores, reanudarSensores } from '@/lib/sensores';
import Link from 'next/link';
import { useAuth, useUser, useClerk } from '@clerk/nextjs';
import { MARCA } from '@/lib/marca';

// Ley de la Casa: hamburguesa en una esquina, el usuario (nombre/foto o "Entrar") en la otra.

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
    <Link href="/sign-in?redirect_url=/app" data-haptic="toque" className="rm-entrar">Entrar</Link>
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

type Item = { href: string; t: string; d: string; priv?: boolean };
const VIAJAR: Item[] = [
  { href: '/app', t: 'Pedir un viaje', d: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
  { href: '/app/schedule', t: 'Programar un viaje', d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2', priv: true },
  { href: '/app/history', t: 'Mis viajes', d: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2', priv: true },
];
const CUENTA: Item[] = [
  { href: '/app/profile', t: 'Mi cuenta y pagos', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0', priv: true },
  { href: '/app/profile#seguridad', t: 'Seguridad y contacto de confianza', d: 'M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6l7-3zM9 12l2 2 4-4', priv: true },
  { href: '/ayuda', t: 'Ayuda con una persona', d: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM9 10.5h.01M12 10.5h.01M15 10.5h.01' },
];
const LEGAL: { href: string; t: string }[] = [
  { href: '/terminos', t: 'Términos y condiciones' },
  { href: '/privacidad', t: 'Aviso de privacidad' },
  { href: '/aviso-ia', t: 'Asistente con IA y uso de datos' },
  { href: '/eliminar-cuenta', t: 'Eliminar mi cuenta' },
];

function Fila({ i, cerrar }: { i: Item; cerrar: () => void }) {
  return (
    <Link href={i.href} onClick={cerrar} data-haptic="toque" className="rmm-fila">
      <span className="rmm-ico"><I d={i.d} /></span><span>{i.t}</span>
      <svg className="rmm-flecha" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  );
}
function Interruptor({ on, onCambio, etiqueta, nota }: { on: boolean; onCambio: (v: boolean) => void; etiqueta: string; nota: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="rmm-ajuste" onClick={() => onCambio(!on)}>
      <span className="rmm-ajuste-tx"><b>{etiqueta}</b><small>{nota}</small></span>
      <span className="rmm-switch" data-on={on ? '1' : '0'}><i /></span>
    </button>
  );
}

export function MenuApp() {
  const [abierto, setAbierto] = useState(false);
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [letra, setLetra] = useState('auto');
  const [vibra, setVibra] = useState(true);
  const [conoce, setConoce] = useState(false);
  const [avisoSensor, setAvisoSensor] = useState('');
  const [foto, setFoto] = useState<string | null>(null);

  const [montado, setMontado] = useState(false);
  useEffect(() => { reanudarSensores(); setMontado(true); }, []);
  useEffect(() => {
    if (!abierto) return;
    setLetra(letraGuardada()); setVibra(hapticosActivos()); setConoce(sensoresActivos()); setAvisoSensor('');
    try { setFoto(sessionStorage.getItem('rideme-foto')); } catch {}
  }, [abierto]);
  useEffect(() => { document.body.style.overflow = abierto ? 'hidden' : ''; if (abierto) document.body.dataset.menu = '1'; else delete document.body.dataset.menu; return () => { document.body.style.overflow = ''; delete document.body.dataset.menu; }; }, [abierto]);
  useEffect(() => {
    if (!abierto) return;
    const abre = () => setAbierto(true); window.addEventListener('rm-abrir-menu', abre);
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    window.addEventListener('keydown', k); return () => { window.removeEventListener('keydown', k); window.removeEventListener('rm-abrir-menu', abre); };
  }, [abierto]);

  const cerrar = () => setAbierto(false);
  const nombre = isSignedIn ? (user?.firstName || user?.fullName || 'Hola') : MARCA.app;
  const imagen = foto || (user?.hasImage ? user.imageUrl : null);
  const ini = (user?.firstName?.[0] || '?').toUpperCase();

  const cambiarConoce = async (v: boolean) => {
    const ok = await setSensores(v);
    setConoce(ok);
    if (v && !ok) { setAvisoSensor('Tu teléfono no dio permiso de movimiento. En iPhone: Ajustes › Safari › Movimiento y orientación.'); haptic('error'); }
    else haptic(ok ? 'exito' : 'toque');
  };

  return (
    <>
      <button aria-label="Abrir menú" aria-expanded={abierto} onClick={() => setAbierto(true)} className="rm-orb" style={{ width: 44, height: 44 }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 8h14M5 12h14M5 16h9" /></svg>
      </button>
      {montado && createPortal(<AnimatePresence>
        {abierto && (
          <div className="rmm rm-escala" role="dialog" aria-modal="true" aria-label="Menú">
            <motion.div className="rmm-velo" onClick={cerrar} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .22 }} />
            <motion.aside className="rmm-cajon rm-vidrio"
              initial={{ x: '-104%' }} animate={{ x: 0 }} exit={{ x: '-104%' }} transition={{ type: 'spring', stiffness: 420, damping: 40 }}
              drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: .5, right: 0 }}
              onDragEnd={(_, i) => { if (i.offset.x < -70 || i.velocity.x < -400) { haptic('suave'); cerrar(); } }}>

              <div className="rmm-cab">
                {isSignedIn ? (
                  <Link href="/app/profile" onClick={cerrar} className="rmm-yo" data-haptic="toque">
                    <span className="rmm-foto">{imagen ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={imagen} alt="" /> : <span>{ini}</span>}</span>
                    <span className="rmm-yo-tx"><b>{nombre}</b><small>Cambia tu foto y tus datos</small></span>
                  </Link>
                ) : (
                  <div className="rmm-yo"><span className="rmm-yo-tx"><b className="rm-marca-top" style={{ fontSize: 22 }}>Ride<span>Me</span></b><small>Viajes al precio que tú propones</small></span></div>
                )}
                <button aria-label="Cerrar menú" onClick={cerrar} className="rmm-x">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </div>

              {!isSignedIn && (
                <div className="rmm-entrar">
                  <Link href="/sign-up?redirect_url=/bienvenida" onClick={cerrar} className="rmm-btn rmm-btn--lima" data-haptic="toque">Crear cuenta</Link>
                  <Link href="/sign-in?redirect_url=/app" onClick={cerrar} className="rmm-btn" data-haptic="toque">Ya tengo cuenta</Link>
                </div>
              )}

              <p className="rmm-sec">Viajar</p>
              <nav className="rmm-grupo">{VIAJAR.filter((i) => isSignedIn || !i.priv).map((i) => <Fila key={i.href} i={i} cerrar={cerrar} />)}</nav>

              <p className="rmm-sec">Tu cuenta</p>
              <nav className="rmm-grupo">{CUENTA.filter((i) => isSignedIn || !i.priv).map((i) => <Fila key={i.href} i={i} cerrar={cerrar} />)}</nav>

              <p className="rmm-sec">Ajustes</p>
              <div className="rmm-grupo">
                <div className="rmm-ajuste rmm-ajuste--col">
                  <span className="rmm-ajuste-tx"><b>Tamaño de letra</b><small>Para leer cómodo, sin lentes</small></span>
                  <div className="rmm-seg" role="radiogroup" aria-label="Tamaño de letra">
                    {TAMANOS.map((t) => (
                      <button key={t.v} type="button" role="radio" aria-checked={letra === t.v} data-on={letra === t.v ? '1' : '0'}
                        onClick={() => { setLetra(t.v); aplicarLetra(t.v); haptic('suave'); }}>
                        {t.v === 'auto' ? 'Auto' : <span style={{ fontSize: `${Math.round(13 * Number(t.v))}px` }}>Aa</span>}
                      </button>
                    ))}
                  </div>
                </div>
                <Interruptor on={vibra} etiqueta="Vibración al tocar" nota="Sientes cada toque en la mano"
                  onCambio={(v) => { setHapticos(v); setVibra(v); if (v) haptic('exito'); }} />
                <Interruptor on={conoce} etiqueta="Que RideMe te conozca" nota="Usa el movimiento del teléfono para entenderte mejor"
                  onCambio={cambiarConoce} />
                {avisoSensor && <p className="rmm-aviso" role="alert">{avisoSensor}</p>}
              </div>

              <Link href="/driver/onboarding" onClick={cerrar} className="rmm-maneja" data-haptic="toque">
                <span><b>¿Tienes auto?</b><small>Maneja con {MARCA.app}. El precio del viaje es tuyo completo.</small></span>
                <span className="rmm-maneja-btn">Quiero manejar</span>
              </Link>

              <p className="rmm-sec">Legal</p>
              <nav className="rmm-grupo rmm-legal">
                {LEGAL.map((l) => <Link key={l.href} href={l.href} onClick={cerrar} className="rmm-fila rmm-fila--chica" data-haptic="toque"><span>{l.t}</span>
                  <svg className="rmm-flecha" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg></Link>)}
              </nav>

              <div className="rmm-pie">
                <span>{MARCA.operador}</span>
                {isSignedIn && <button onClick={() => signOut({ redirectUrl: '/app' })} className="rmm-salir">Cerrar sesión</button>}
              </div>
            </motion.aside>
            <style dangerouslySetInnerHTML={{ __html: CSS }} />
          </div>
        )}
      </AnimatePresence>, document.body)}
    </>
  );
}

const CSS = `
.rmm{position:fixed;inset:0;z-index:300}
body[data-menu="1"] .rm-avatar,body[data-menu="1"] .rm-entrar{opacity:0;pointer-events:none;transition:opacity .18s}
.rmm-velo{position:absolute;inset:0;background:rgba(0,0,0,.7);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.rmm-cajon{position:absolute;top:0;bottom:0;left:0;width:min(86vw,340px);border-radius:0 28px 28px 0;overflow-y:auto;overscroll-behavior:contain;background:#0E100C!important;border-right:1px solid rgba(198,244,50,.14);
 padding:calc(env(safe-area-inset-top) + 10px) 12px calc(env(safe-area-inset-bottom) + 14px);display:flex;flex-direction:column;color:#fff;touch-action:pan-y}
.rmm-cajon>*{flex-shrink:0}
.rmm-cab{display:flex;align-items:center;gap:10px;padding:6px 4px 14px}
.rmm-yo{flex:1;min-width:0;display:flex;align-items:center;gap:12px;color:#fff;text-decoration:none}
.rmm-foto{width:52px;height:52px;flex-shrink:0;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-weight:800;font-size:20px;color:#0B1100;
 background:linear-gradient(160deg,#EFFF9A,#C6F432);box-shadow:0 0 0 2px rgba(20,22,18,.6),0 0 0 3px rgba(214,255,58,.6)}
.rmm-foto img{width:100%;height:100%;object-fit:cover}
.rmm-yo-tx{display:flex;flex-direction:column;min-width:0}
.rmm-yo-tx b{font-family:var(--font-display);font-size:18px;letter-spacing:-.025em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rmm-yo-tx small{font-size:12.5px;color:var(--tx3);margin-top:2px}
.rmm-x{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(255,255,255,.1)}
.rmm-entrar{display:grid;gap:8px;padding:0 4px 8px}
.rmm-btn{display:flex;align-items:center;justify-content:center;min-height:46px;border-radius:14px;font-weight:800;font-size:15px;color:#fff;text-decoration:none;
 background:rgba(255,255,255,.07);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(255,255,255,.12)}
.rmm-btn--lima{color:#0B1100;background:linear-gradient(180deg,#EFFF8A,#C6F432 60%,#A9D41C);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),0 10px 22px -12px rgba(198,244,50,.8)}
.rmm-sec{margin:16px 12px 6px;font-size:11.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--tx3)}
.rmm-grupo{display:grid;gap:1px;border-radius:18px;overflow:hidden;background:rgba(255,255,255,.06);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),inset 0 0 0 1px rgba(255,255,255,.07)}
.rmm-fila{display:flex;align-items:center;gap:12px;min-height:50px;padding:0 14px;color:#fff;text-decoration:none;font-size:15px;font-weight:600;background:rgba(10,12,9,.25)}
.rmm-fila:active{background:rgba(214,255,58,.08)}
.rmm-fila--chica{min-height:44px;font-size:14px;font-weight:500;color:var(--tx2)}
.rmm-ico{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;color:#E6FF8A;background:rgba(214,255,58,.1);box-shadow:inset 0 0 0 1px rgba(214,255,58,.16)}
.rmm-flecha{margin-left:auto;color:var(--tx3);flex-shrink:0}
.rmm-ajuste{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:10px 14px;text-align:left;color:#fff;background:rgba(10,12,9,.25)}
.rmm-ajuste--col{flex-direction:column;align-items:stretch}
.rmm-ajuste-tx{flex:1;display:flex;flex-direction:column;min-width:0}
.rmm-ajuste-tx b{font-size:15px;font-weight:600}
.rmm-ajuste-tx small{font-size:12.5px;color:var(--tx3);margin-top:2px;line-height:1.35}
.rmm-switch{position:relative;flex-shrink:0;width:50px;height:30px;border-radius:999px;background:rgba(255,255,255,.14);box-shadow:inset 0 1px 3px rgba(0,0,0,.5);transition:background .22s var(--e-suave)}
.rmm-switch i{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 3px 8px rgba(0,0,0,.35);transition:transform .26s var(--e-resorte)}
.rmm-switch[data-on="1"]{background:#C6F432}
.rmm-switch[data-on="1"] i{transform:translateX(20px)}
.rmm-seg{display:grid;grid-template-columns:1.4fr repeat(4,1fr);gap:4px;padding:3px;margin-top:10px;border-radius:12px;background:rgba(0,0,0,.35);box-shadow:inset 0 1px 2px rgba(0,0,0,.5)}
.rmm-seg button{min-height:36px;border-radius:9px;font-weight:700;font-size:13px;color:var(--tx2)}
.rmm-seg button[data-on="1"]{color:#0B1100;background:linear-gradient(180deg,#EFFF8A,#C6F432);box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 4px 10px -6px rgba(198,244,50,.8)}
.rmm-aviso{margin:0;padding:10px 14px;font-size:12.5px;line-height:1.4;color:#FFD1D1;background:rgba(255,59,48,.12)}
.rmm-maneja{display:flex;align-items:center;gap:12px;margin-top:16px;padding:14px;border-radius:18px;color:#fff;text-decoration:none;
 background:linear-gradient(135deg,rgba(214,255,58,.16),rgba(214,255,58,.04));box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(214,255,58,.22)}
.rmm-maneja span:first-child{flex:1;display:flex;flex-direction:column}
.rmm-maneja b{font-size:15px}
.rmm-maneja small{font-size:12.5px;color:var(--tx2);margin-top:2px;line-height:1.35}
.rmm-maneja-btn{flex-shrink:0;padding:9px 12px;border-radius:11px;font-weight:800;font-size:13px;color:#0B1100;background:linear-gradient(180deg,#EFFF8A,#C6F432)}
.rmm-pie{margin-top:auto;padding:18px 12px 0;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:11.5px;color:var(--tx3)}
.rmm-salir{font-size:13px;font-weight:700;color:var(--tx2);padding:8px 0}
`;
