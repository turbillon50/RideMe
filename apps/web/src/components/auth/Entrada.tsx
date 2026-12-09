'use client';
import { haptic } from '@/lib/haptics';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useClerk, useSignIn, useSignUp } from '@clerk/nextjs';

type Modo = 'entrar' | 'crear';
type Paso = 'datos' | 'codigo' | 'usuario';

/** Solo rutas internas: evita mandar a la persona a otro sitio por un parámetro. */
function destinoSeguro(raw: string | null, modo: Modo) {
  const def = modo === 'crear' ? '/bienvenida' : '/app';
  if (!raw) return def;
  try {
    const u = new URL(raw, window.location.origin);
    if (u.origin !== window.location.origin) return def;
    return u.pathname + u.search + u.hash;
  } catch { return def; }
}

const ERRORES: Record<string, string> = {
  form_identifier_not_found: 'No encontramos una cuenta con ese usuario o correo.',
  form_password_incorrect: 'La contraseña no coincide.',
  form_password_pwned: 'Esa contraseña apareció en una filtración pública. Usa otra.',
  form_password_length_too_short: 'La contraseña necesita al menos 8 caracteres.',
  form_password_validation_failed: 'La contraseña no coincide.',
  form_identifier_exists: 'Ese correo o usuario ya tiene cuenta. Entra con él.',
  form_username_invalid_character: 'El usuario solo puede llevar letras, números, guion y guion bajo.',
  form_username_invalid_length: 'El usuario debe tener entre 4 y 64 caracteres.',
  form_param_format_invalid: 'Revisa el formato del dato.',
  form_code_incorrect: 'El código no es correcto.',
  verification_expired: 'El código venció. Te mandamos otro.',
  verification_failed: 'No se pudo verificar. Pide otro código.',
  too_many_requests: 'Demasiados intentos. Espera un minuto.',
  captcha_invalid: 'No pasó la verificación anti-robots. Intenta de nuevo.',
  captcha_unavailable: 'La verificación anti-robots no cargó. Recarga la página.',
  session_exists: 'Ya tienes la sesión abierta.',
  identifier_already_signed_in: 'Ya tienes la sesión abierta.',
};

function mensaje(e: any) {
  const x = e?.errors?.[0];
  if (!x) return 'Algo falló. Intenta de nuevo.';
  return ERRORES[x.code] || x.longMessage || x.message || 'Algo falló. Intenta de nuevo.';
}

function BotonGoogle({ onClick, ocupado }: { onClick: () => void; ocupado: boolean }) {
  return (
    <button type="button" className="rm-g" onClick={onClick} disabled={ocupado} aria-label="Continuar con Google">
      <span className="rm-g-brillo" aria-hidden />
      <svg viewBox="0 0 48 48" className="rm-g-letra" aria-hidden>
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
    </button>
  );
}

function Huella() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <path d="M12 11v3.5a6 6 0 0 1-1.2 3.6" /><path d="M8.6 9.2A4 4 0 0 1 16 11v2.2a10 10 0 0 1-.9 4.1" />
      <path d="M6.3 7.2A7 7 0 0 1 19 11v1.6" /><path d="M5 11v1.5a8 8 0 0 1-1 3.9" /><path d="M8 12.5a10 10 0 0 1-1.6 5.6" /><path d="M9.5 4.6A8.6 8.6 0 0 1 20.6 9" />
    </svg>
  );
}

function Ojo({ abierto }: { abierto: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.8" />
      {!abierto && <path d="M4 20 20 4" />}
    </svg>
  );
}

// Llave de este teléfono: 'espera' = ya tomamos la cara, falta amarrarla a la cuenta; 'amarrada' = ya entra con la cara.
const LLAVE = 'rideme-llave';
const llaveLocal = () => { try { return localStorage.getItem(LLAVE) || ''; } catch { return ''; } };
const setLlaveLocal = (v: string) => { try { v ? localStorage.setItem(LLAVE, v) : localStorage.removeItem(LLAVE); } catch {} };

function Cara() {
  return (
    <svg viewBox="0 0 48 48" width="52" height="52" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 15V10a4 4 0 0 1 4-4h5M33 6h5a4 4 0 0 1 4 4v5M42 33v5a4 4 0 0 1-4 4h-5M15 42h-5a4 4 0 0 1-4-4v-5" />
      <path d="M17 18v3M31 18v3M24 19v8h-2M18 32c3.5 3 8.5 3 12 0" />
    </svg>
  );
}

export function Entrada({ modo }: { modo: Modo }) {
  const params = useSearchParams();
  const { isLoaded: listoIn, signIn, setActive: activarIn } = useSignIn();
  const { isLoaded: listoUp, signUp, setActive: activarUp } = useSignUp();
  const listo = listoIn && listoUp;
  const clerk = useClerk();
  // La G solo aparece cuando Google está prendido en Clerk; así nunca hay un botón que no hace nada.
  const conGoogleActivo = listo && (((clerk as any).__unstable__environment?.userSettings?.authenticatableSocialStrategies ?? []) as string[]).includes('oauth_google');

  const [paso, setPaso] = useState<Paso>('datos');
  const [usuario, setUsuario] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [codigoDeEntrada, setCodigoDeEntrada] = useState(false); // código por dispositivo nuevo al entrar
  const [factor, setFactor] = useState<'email_code' | 'totp' | 'backup_code'>('email_code'); // segundo paso al entrar
  // Segundo paso: si la persona activó su app autenticadora, se la pedimos; si no, código al correo.
  const pedirSegundo = async (r: any) => {
    const lista = (r.supportedSecondFactors || []) as any[];
    if (r.status === 'needs_second_factor' && lista.some((x) => x.strategy === 'totp')) { setFactor('totp'); setCodigo(''); setPaso('codigo'); return true; }
    const f = lista.find((x) => x.strategy === 'email_code');
    if (!f) return false;
    await signIn!.prepareSecondFactor({ strategy: 'email_code', emailAddressId: f.emailAddressId } as any);
    setFactor('email_code'); setCodigoDeEntrada(true); setPaso('codigo');
    return true;
  };

  const destino = () => destinoSeguro(params.get('redirect_url'), modo);

  // Regreso de Google sin usuario: pedimos solo el nombre de usuario.
  useEffect(() => {
    if (!listo || modo !== 'crear' || params.get('continuar') !== '1') return;
    if (signUp?.status === 'missing_requirements' && signUp.missingFields?.includes('username')) setPaso('usuario');
  }, [listo, modo, params, signUp]);

  const terminar = async (sessionId: string | null, cual: 'in' | 'up') => {
    if (!sessionId) return;
    await (cual === 'in' ? activarIn : activarUp)!({ session: sessionId });
    window.location.assign(destino());
  };

  const conGoogle = async () => {
    if (!listo || !signIn) return;
    setError(''); setOcupado(true);
    try {
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: destino(),
      });
    } catch (e) { setError(mensaje(e)); setOcupado(false); }
  };

  // Entrada (Luis 9-dic-2026): 1) tu cara  2) la esfera de Google  3) "Entrar de otra manera" con tus datos.
  const [fase, setFase] = useState<'cara' | 'google' | 'otra'>('google');
  const [yaAmarrada, setYaAmarrada] = useState(false);
  useEffect(() => {
    const hay = typeof window !== 'undefined' && !!(window as any).PublicKeyCredential;
    const l = llaveLocal();
    setYaAmarrada(l === 'amarrada');
    setFase(hay && l !== 'espera' ? 'cara' : 'google');
  }, []);

  const crearLlave = async () => {
    const { startRegistration } = await import('@simplewebauthn/browser');
    const op = await fetch('/api/llave/crear').then((r) => r.json());
    const resp = await startRegistration({ optionsJSON: op });
    const r = await fetch('/api/llave/crear', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(resp) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'No se pudo guardar tu Face ID.');
    setLlaveLocal('espera'); haptic('exito'); setFase('google');
  };
  const entrarConLlave = async (): Promise<'listo' | 'nueva'> => {
    const { startAuthentication } = await import('@simplewebauthn/browser');
    const op = await fetch('/api/llave/entrar').then((r) => r.json());
    const resp = await startAuthentication({ optionsJSON: op });
    const r = await fetch('/api/llave/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(resp) });
    const d = await r.json();
    if (r.status === 404 || d.pendiente) return 'nueva';
    if (!r.ok || !d.ticket) throw new Error(d.error || 'No pudimos validar tu Face ID.');
    const si: any = await signIn!.create({ strategy: 'ticket', ticket: d.ticket } as any);
    if (si.status === 'complete') { haptic('exito'); await terminar(si.createdSessionId, 'in'); return 'listo'; }
    throw new Error('Tu cuenta pide otra verificación. Entra con Google o con tus datos.');
  };
  const conCara = async () => {
    if (!listo || ocupado) return;
    setError(''); setOcupado(true);
    try {
      if (yaAmarrada) {
        if ((await entrarConLlave()) === 'nueva') { setLlaveLocal(''); setYaAmarrada(false); await crearLlave(); }
      } else await crearLlave();
    } catch (e: any) {
      haptic('error');
      setError(e?.name === 'NotAllowedError' ? 'No se tomó tu cara. Toca otra vez, o entra de otra manera.' : e?.message || mensaje(e));
    } finally { setOcupado(false); }
  };

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!listo || ocupado) return;
    setError(''); setOcupado(true);
    try {
      if (paso === 'usuario') {
        const r = await signUp!.update({ username: usuario.trim() });
        if (r.status === 'complete') return terminar(r.createdSessionId, 'up');
        setError('Falta un dato para terminar tu cuenta. Escríbenos desde Ayuda.');
      } else if (modo === 'crear' && paso === 'datos') {
        if (clave.length < 8) { setError('La contraseña necesita al menos 8 caracteres.'); return; }
        const r = await signUp!.create({ username: usuario.trim(), emailAddress: correo.trim(), password: clave });
        if (r.status === 'complete') return terminar(r.createdSessionId, 'up');
        await signUp!.prepareEmailAddressVerification({ strategy: 'email_code' });
        setPaso('codigo');
      } else if (modo === 'crear' && paso === 'codigo') {
        const r = await signUp!.attemptEmailAddressVerification({ code: codigo.trim() });
        if (r.status === 'complete') return terminar(r.createdSessionId, 'up');
        setError('Tu correo quedó verificado, pero falta un dato. Escríbenos desde Ayuda.');
      } else if (modo === 'entrar' && paso === 'datos') {
        const r: any = await signIn!.create({ identifier: usuario.trim(), password: clave });
        if (r.status === 'complete') return terminar(r.createdSessionId, 'in');
        if (r.status === 'needs_second_factor' || r.status === 'needs_client_trust') {
          if (!(await pedirSegundo(r))) setError('Tu cuenta pide otra verificación. Escríbenos desde Ayuda.');
          return;
        }
        setError('No pudimos terminar la entrada. Intenta de nuevo.');
      } else if (modo === 'entrar' && paso === 'codigo') {
        const r = await signIn!.attemptSecondFactor({ strategy: factor, code: codigo.trim() } as any);
        if (r.status === 'complete') return terminar(r.createdSessionId, 'in');
        setError('El código no terminó la entrada. Pide otro.');
      }
    } catch (e: any) {
      const code = e?.errors?.[0]?.code;
      if (code === 'session_exists' || code === 'identifier_already_signed_in') { window.location.assign(destino()); return; }
      setError(mensaje(e));
    } finally { setOcupado(false); }
  };

  const reenviar = async () => {
    setError('');
    try {
      if (modo === 'crear') await signUp!.prepareEmailAddressVerification({ strategy: 'email_code' });
      else {
        const f = (signIn as any)?.supportedSecondFactors?.find((x: any) => x.strategy === 'email_code');
        await signIn!.prepareSecondFactor({ strategy: 'email_code', emailAddressId: f?.emailAddressId } as any);
      }
      setError('Te mandamos un código nuevo.');
    } catch (e) { setError(mensaje(e)); }
  };

  const qs = params.get('redirect_url') ? `?redirect_url=${encodeURIComponent(params.get('redirect_url')!)}` : '';
  const titulo = paso === 'codigo' && factor === 'totp' ? 'Tu código de seguridad'
    : paso === 'codigo' && factor === 'backup_code' ? 'Código de respaldo'
    : paso === 'codigo' ? 'Revisa tu correo'
    : paso === 'usuario' ? 'Elige tu usuario'
    : modo === 'crear' ? 'Crea tu cuenta' : 'Entra a RideMe';
  const sub = paso === 'codigo' && factor === 'totp' ? 'Abre tu app autenticadora (Google Authenticator, 1Password…) y escribe los 6 dígitos de RideMe.'
    : paso === 'codigo' && factor === 'backup_code' ? 'Escribe uno de los códigos de respaldo que guardaste al activar la verificación en dos pasos.'
    : paso === 'codigo'
    ? (codigoDeEntrada ? 'Es la primera vez que entras desde este equipo. Te mandamos un código de 6 dígitos.' : 'Te mandamos un código de 6 dígitos para confirmar tu correo.')
    : paso === 'usuario' ? 'Es como te verán los conductores y pasajeros.'
    : conGoogleActivo ? 'Toca la G para entrar con Google en un segundo.' : modo === 'crear' ? 'Usuario, correo y contraseña. Listo en un minuto.' : 'Con tu usuario o correo y tu contraseña.';

  return (
    <main className="rm-entrada">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <Link href="/conoce" className="rm-marca" aria-label="RideMe">
        <span>Ride<b>Me</b></span>
      </Link>

      {paso === 'datos' && fase === 'cara' ? (
        <section className="rm-caja rm-caja--cara">
          <h1>{yaAmarrada ? 'Entra con tu cara' : 'Tu cara es tu llave'}</h1>
          <p className="rm-sub">{yaAmarrada ? 'Un toque y estás dentro.' : 'Toca y mira tu teléfono. Desde hoy entras a RideMe solo con tu cara.'}</p>
          <button type="button" className="rm-cara" onClick={conCara} disabled={!listo || ocupado} aria-label="Entrar con Face ID o huella">
            <span className="rm-g-brillo" aria-hidden />
            {ocupado ? <span className="rm-giro rm-giro--claro" aria-label="Cargando" /> : <Cara />}
          </button>
          <p className="rm-cara-pie">Face ID o huella</p>
          {error && <p className="rm-error" role="alert">{error}</p>}
          <button type="button" className="rm-link rm-otra" onClick={() => { setError(''); setFase(conGoogleActivo ? 'google' : 'otra'); }}>Entrar de otra manera</button>
        </section>
      ) : (
      <section className="rm-caja">
        <h1>{titulo}</h1>
        <p className="rm-sub">{paso === 'datos' && fase === 'google' && conGoogleActivo ? (llaveLocal() === 'espera' ? 'Tu cara ya quedó. Ahora toca la G y listo.' : 'Toca la G y entras en un segundo.') : sub}</p>

        {paso === 'datos' && conGoogleActivo && (
          <>
            <BotonGoogle onClick={conGoogle} ocupado={!listo || ocupado} />
            {fase === 'google' && (
              <button type="button" className="rm-link rm-otra" onClick={() => { setError(''); setFase('otra'); }}>Entrar de otra manera</button>
            )}
            {fase === 'otra' && <div className="rm-o"><span />con tus datos<span /></div>}
          </>
        )}

        {!(paso === 'datos' && conGoogleActivo && fase === 'google') && (
        <form onSubmit={enviar} className="rm-form" noValidate>
          {paso === 'datos' && (
            <>
              <label className="rm-campo">
                <span>{modo === 'crear' ? 'Usuario' : 'Usuario o correo'}</span>
                <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username"
                  autoCapitalize="none" spellCheck={false} required minLength={modo === 'crear' ? 4 : 1}
                  placeholder={modo === 'crear' ? 'tu_usuario' : 'usuario o correo'} />
              </label>
              {modo === 'crear' && (
                <label className="rm-campo">
                  <span>Correo</span>
                  <input type="email" inputMode="email" value={correo} onChange={(e) => setCorreo(e.target.value)}
                    autoComplete="email" autoCapitalize="none" required placeholder="tucorreo@ejemplo.com" />
                </label>
              )}
              <label className="rm-campo">
                <span>Contraseña {modo === 'crear' && <em>mínimo 8</em>}</span>
                <div className="rm-clave">
                  <input type={ver ? 'text' : 'password'} value={clave} onChange={(e) => setClave(e.target.value)}
                    autoComplete={modo === 'crear' ? 'new-password' : 'current-password'} required minLength={8} placeholder="••••••••" />
                  <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    <Ojo abierto={ver} />
                  </button>
                </div>
              </label>
              {modo === 'crear' && <div id="clerk-captcha" className="rm-captcha" />}
            </>
          )}

          {paso === 'codigo' && (
            <label className="rm-campo">
              <span>Código</span>
              <input className="rm-codigo" value={codigo} onChange={(e) => setCodigo(factor === 'backup_code' ? e.target.value.replace(/[^a-z0-9]/gi, '').slice(0, 12).toLowerCase() : e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode={factor === "backup_code" ? "text" : "numeric"} autoComplete="one-time-code" placeholder={factor === "backup_code" ? "abcd1234" : "000000"} autoFocus />
            </label>
          )}

          {paso === 'usuario' && (
            <label className="rm-campo">
              <span>Usuario</span>
              <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoCapitalize="none" spellCheck={false} placeholder="tu_usuario" autoFocus />
            </label>
          )}

          {error && <p className="rm-error" role="alert">{error}</p>}

          <button type="submit" className="rm-ir" disabled={!listo || ocupado}>
            {ocupado ? <span className="rm-giro" aria-label="Cargando" /> :
              paso === 'codigo' ? 'Confirmar' : paso === 'usuario' ? 'Listo' : modo === 'crear' ? 'Crear mi cuenta' : 'Entrar'}
          </button>

          {paso === 'codigo' && factor === 'email_code' && <button type="button" className="rm-link" onClick={reenviar}>Mandar otro código</button>}
          {paso === 'codigo' && factor !== 'email_code' && (
            <button type="button" className="rm-link" onClick={() => { setFactor(factor === 'totp' ? 'backup_code' : 'totp'); setCodigo(''); setError(''); }}>
              {factor === 'totp' ? 'No tengo mi teléfono: usar un código de respaldo' : 'Usar mi app autenticadora'}
            </button>
          )}
        </form>
        )}
        {paso === 'datos' && fase === 'google' && conGoogleActivo && error && <p className="rm-error" role="alert">{error}</p>}

        {paso === 'datos' && (
          <p className="rm-cambio">
            {modo === 'crear'
              ? <>¿Ya tienes cuenta? <Link href={`/sign-in${qs}`}>Entrar</Link></>
              : <>¿Primera vez? <Link href={`/sign-up${qs}`}>Crear cuenta</Link></>}
          </p>
        )}
        {modo === 'crear' && paso === 'datos' && (
          <p className="rm-legal">Al crear tu cuenta aceptas los <Link href="/terminos">términos</Link> y el <Link href="/privacidad">aviso de privacidad</Link>.</p>
        )}
      </section>
      )}
    </main>
  );
}

const CSS = `
.rm-entrada{min-height:100dvh;background:radial-gradient(90% 45% at 50% -5%,rgba(190,255,20,.16) 0%,rgba(0,0,0,0) 60%),#000;color:#FFFFFF;display:flex;flex-direction:column;align-items:center;padding:calc(env(safe-area-inset-top) + 28px) 20px calc(env(safe-area-inset-bottom) + 40px);font-family:var(--font-body)}
.rm-marca{align-self:flex-start;display:flex;align-items:center;gap:8px;text-decoration:none;color:#FFFFFF;font-family:var(--font-display);font-weight:800;font-size:20px}
.rm-marca b{color:#D6FF3A;font-weight:800}
.rm-caja{width:100%;max-width:400px;margin-top:4vh;display:flex;flex-direction:column;align-items:center;text-align:center;
 background:linear-gradient(180deg,#0C0F07 0%,#000 100%);border:1px solid rgba(214,255,58,.28);border-radius:28px;padding:30px 22px 26px;
 box-shadow:0 0 0 1px rgba(0,0,0,1),0 30px 80px -30px rgba(190,255,20,.35),inset 0 1px 0 rgba(255,255,255,.08)}
.rm-caja h1{font-family:var(--font-display);font-weight:800;font-size:30px;letter-spacing:-.025em;margin:0;color:#FFFFFF}
.rm-sub{color:#C4CEBC;font-size:14.5px;margin:8px 0 24px;line-height:1.45;max-width:300px;font-weight:500}
.rm-g{position:relative;width:136px;height:136px;border-radius:50%;border:0;cursor:pointer;overflow:hidden;display:grid;place-items:center;
 background:radial-gradient(circle at 34% 24%,#5a5a5a 0%,#262626 22%,#0b0b0b 55%,#000 82%,#141414 100%);
 box-shadow:0 22px 44px -14px rgba(0,0,0,.9),0 0 0 1px rgba(198,244,50,.35),0 0 34px -6px rgba(198,244,50,.28),inset 0 -14px 22px rgba(255,255,255,.07),inset 0 10px 16px rgba(255,255,255,.16);
 transition:transform .16s cubic-bezier(.3,.7,.4,1),box-shadow .16s;-webkit-tap-highlight-color:transparent}
.rm-g:hover{transform:translateY(-2px);box-shadow:0 28px 52px -14px rgba(0,0,0,.95),0 0 0 1px rgba(198,244,50,.55),0 0 44px -4px rgba(198,244,50,.4),inset 0 -14px 22px rgba(255,255,255,.08),inset 0 10px 16px rgba(255,255,255,.2)}
.rm-g:active{transform:scale(.93) translateY(2px);box-shadow:0 8px 18px -8px rgba(0,0,0,.9),0 0 0 1px rgba(198,244,50,.45),inset 0 -6px 12px rgba(255,255,255,.04),inset 0 12px 20px rgba(0,0,0,.6)}
.rm-g:disabled{cursor:progress}
.rm-g-brillo{position:absolute;top:6%;left:18%;width:64%;height:38%;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,0));pointer-events:none}
.rm-g-letra{position:relative;width:46%;height:46%;filter:drop-shadow(0 2px 6px rgba(0,0,0,.6))}
.rm-llave{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:50px;margin-top:12px;border-radius:16px;cursor:pointer;
 background:linear-gradient(180deg,#1C1C1C,#0A0A0A);border:1px solid rgba(198,244,50,.45);color:#FFFFFF;font-weight:700;font-size:15px;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 10px 22px -12px rgba(0,0,0,.9);transition:transform .14s,border-color .14s}
.rm-llave svg{color:#D6FF3A}
.rm-llave:hover{border-color:rgba(198,244,50,.75)}
.rm-llave:active{transform:scale(.97)}
.rm-o{display:flex;align-items:center;gap:12px;width:100%;color:#B9C2AE;font-size:12px;font-weight:700;margin:26px 0 16px;text-transform:uppercase;letter-spacing:.1em}
.rm-o span{flex:1;height:1px;background:rgba(214,255,58,.25)}
.rm-form{width:100%;display:flex;flex-direction:column;gap:14px;text-align:left}
.rm-campo{display:flex;flex-direction:column;gap:7px}
.rm-campo>span{font-size:13px;color:#FFFFFF;font-weight:700;letter-spacing:.01em}
.rm-campo em{font-style:normal;color:#D6FF3A;font-weight:700;margin-left:6px;font-size:12px}
.rm-campo input{width:100%;height:52px;border-radius:14px;border:1.5px solid #3A4A12;background:#000;color:#FFFFFF;padding:0 15px;font-size:16px;font-weight:600;outline:none;
 box-shadow:inset 0 2px 6px rgba(0,0,0,.9),0 1px 0 rgba(214,255,58,.08);transition:border-color .15s,box-shadow .15s}
.rm-campo input:hover{border-color:#5C7418}
.rm-campo input:focus{border-color:#D6FF3A;box-shadow:inset 0 2px 6px rgba(0,0,0,.9),0 0 0 4px rgba(214,255,58,.22),0 0 22px -4px rgba(214,255,58,.5)}
.rm-campo input::placeholder{color:#7F8975;font-weight:500}
.rm-clave{position:relative}
.rm-clave input{padding-right:50px}
.rm-clave button{position:absolute;right:7px;top:7px;width:38px;height:38px;border:0;border-radius:11px;background:#11160A;color:#D6FF3A;display:grid;place-items:center;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.rm-clave button:active{transform:scale(.92)}
.rm-codigo{text-align:center;letter-spacing:.5em;font-family:var(--font-mono);font-size:22px!important}
.rm-captcha:empty{display:none}
.rm-error{margin:2px 0 0;font-size:14px;font-weight:600;color:#FFD2CB;background:#2A0905;border:1px solid #FF5A46;border-radius:12px;padding:10px 12px}
.rm-ir{position:relative;overflow:hidden;margin-top:8px;height:56px;border:0;border-radius:16px;cursor:pointer;font-family:var(--font-display);font-weight:800;font-size:17px;color:#000;
 background:linear-gradient(180deg,#F4FF8A 0%,#D6FF3A 40%,#A8D90A 100%);
 box-shadow:0 14px 34px -10px rgba(190,255,20,.7),0 0 0 1px rgba(233,255,138,.6),inset 0 -4px 0 rgba(60,90,0,.45),inset 0 1px 0 rgba(255,255,255,.8);
 transition:transform .12s,box-shadow .12s;display:grid;place-items:center}
.rm-ir::before{content:'';position:absolute;left:5%;right:40%;top:5px;height:42%;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,0));pointer-events:none}
.rm-ir>*{position:relative}
.rm-ir:hover{box-shadow:0 18px 40px -10px rgba(190,255,20,.85),0 0 0 1px rgba(233,255,138,.7),inset 0 -4px 0 rgba(60,90,0,.45),inset 0 1px 0 rgba(255,255,255,.8)}
.rm-ir:active{transform:translateY(2px) scale(.985);box-shadow:0 4px 12px -6px rgba(190,255,20,.6),inset 0 3px 6px rgba(60,90,0,.45)}
.rm-ir:disabled{cursor:progress}
.rm-giro{width:20px;height:20px;border-radius:50%;border:2.5px solid rgba(0,0,0,.25);border-top-color:#000;animation:rmgiro .7s linear infinite}
@keyframes rmgiro{to{transform:rotate(360deg)}}
.rm-link{background:none;border:0;color:#D6FF3A;font-size:14px;font-weight:700;cursor:pointer;padding:8px}
.rm-cambio{margin-top:22px;color:#E6EBDF;font-size:14.5px;font-weight:500}
.rm-cambio a,.rm-legal a{color:#D6FF3A;font-weight:800;text-decoration:none}
.rm-cambio a:hover,.rm-legal a:hover{text-decoration:underline}
.rm-legal{margin-top:12px;color:#A9B29E;font-size:12.5px;line-height:1.5}
.rm-caja--cara{padding-top:38px;padding-bottom:22px}
.rm-cara{position:relative;width:148px;height:148px;margin-top:6px;border-radius:44px;border:0;cursor:pointer;overflow:hidden;display:grid;place-items:center;color:#D6FF3A;
 background:radial-gradient(circle at 34% 24%,#4a4a4a 0%,#1e1e1e 26%,#0a0a0a 60%,#000 100%);
 box-shadow:0 24px 48px -16px rgba(0,0,0,.95),0 0 0 1px rgba(198,244,50,.4),0 0 40px -6px rgba(198,244,50,.32),inset 0 -14px 22px rgba(255,255,255,.06),inset 0 10px 16px rgba(255,255,255,.14);
 transition:transform .16s var(--e-resorte),box-shadow .16s}
.rm-cara:active{transform:scale(.93);box-shadow:0 8px 18px -8px rgba(0,0,0,.9),0 0 0 1px rgba(198,244,50,.5),inset 0 12px 20px rgba(0,0,0,.6)}
.rm-cara svg{position:relative;filter:drop-shadow(0 0 10px rgba(214,255,58,.45))}
.rm-cara-pie{margin:14px 0 4px;color:#9AA391;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.rm-giro--claro{border-color:rgba(214,255,58,.25);border-top-color:#D6FF3A}
.rm-otra{margin-top:18px;color:#E6EBDF;font-weight:600;text-decoration:underline;text-decoration-color:rgba(214,255,58,.55);text-underline-offset:4px}
`;
