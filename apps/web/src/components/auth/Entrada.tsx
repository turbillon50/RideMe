'use client';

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
      <svg viewBox="0 0 100 100" className="rm-g-letra" aria-hidden>
        <defs>
          <linearGradient id="rmgN" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6b6b6b" />
            <stop offset="0.42" stopColor="#141414" />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
          <linearGradient id="rmgB" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id="rmgC">
            <text x="52" y="74" textAnchor="middle" fontFamily="Sora, Figtree, system-ui, sans-serif" fontWeight="800" fontSize="78">G</text>
          </clipPath>
        </defs>
        <text x="52" y="74" textAnchor="middle" fontFamily="Sora, Figtree, system-ui, sans-serif" fontWeight="800" fontSize="78" fill="url(#rmgN)">G</text>
        <rect x="0" y="16" width="100" height="26" fill="url(#rmgB)" clipPath="url(#rmgC)" />
      </svg>
    </button>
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
          const f = (r.supportedSecondFactors || []).find((x: any) => x.strategy === 'email_code');
          if (!f) { setError('Tu cuenta pide otra verificación. Escríbenos desde Ayuda.'); return; }
          await signIn!.prepareSecondFactor({ strategy: 'email_code', emailAddressId: f.emailAddressId } as any);
          setCodigoDeEntrada(true); setPaso('codigo');
          return;
        }
        setError('No pudimos terminar la entrada. Intenta de nuevo.');
      } else if (modo === 'entrar' && paso === 'codigo') {
        const r = await signIn!.attemptSecondFactor({ strategy: 'email_code', code: codigo.trim() } as any);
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
  const titulo = paso === 'codigo' ? 'Revisa tu correo'
    : paso === 'usuario' ? 'Elige tu usuario'
    : modo === 'crear' ? 'Crea tu cuenta' : 'Entra a RideMe';
  const sub = paso === 'codigo'
    ? (codigoDeEntrada ? 'Es la primera vez que entras desde este equipo. Te mandamos un código de 6 dígitos.' : 'Te mandamos un código de 6 dígitos para confirmar tu correo.')
    : paso === 'usuario' ? 'Es como te verán los conductores y pasajeros.'
    : conGoogleActivo ? 'Toca la G para entrar con Google en un segundo.' : modo === 'crear' ? 'Usuario, correo y contraseña. Listo en un minuto.' : 'Con tu usuario o correo y tu contraseña.';

  return (
    <main className="rm-entrada">
      <style>{CSS}</style>
      <Link href="/conoce" className="rm-marca" aria-label="RideMe">
        <img src="/brand/icon.svg" alt="" width={34} height={34} />
        <span>Ride<b>Me</b></span>
      </Link>

      <section className="rm-caja">
        <h1>{titulo}</h1>
        <p className="rm-sub">{sub}</p>

        {paso === 'datos' && conGoogleActivo && (
          <>
            <BotonGoogle onClick={conGoogle} ocupado={!listo || ocupado} />
            <div className="rm-o"><span />o con tu usuario<span /></div>
          </>
        )}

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
              <input className="rm-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" autoComplete="one-time-code" placeholder="000000" autoFocus />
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

          {paso === 'codigo' && <button type="button" className="rm-link" onClick={reenviar}>Mandar otro código</button>}
        </form>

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
    </main>
  );
}

const CSS = `
.rm-entrada{min-height:100dvh;background:radial-gradient(90% 45% at 50% -5%,rgba(190,255,20,.16) 0%,rgba(0,0,0,0) 60%),#000;color:#FFFFFF;display:flex;flex-direction:column;align-items:center;padding:28px 20px 40px;font-family:var(--font-body)}
.rm-marca{align-self:flex-start;display:flex;align-items:center;gap:8px;text-decoration:none;color:#FFFFFF;font-family:var(--font-display);font-weight:800;font-size:20px}
.rm-marca b{color:#D6FF3A;font-weight:800}
.rm-caja{width:100%;max-width:400px;margin-top:4vh;display:flex;flex-direction:column;align-items:center;text-align:center;
 background:linear-gradient(180deg,#0C0F07 0%,#000 100%);border:1px solid rgba(214,255,58,.28);border-radius:28px;padding:30px 22px 26px;
 box-shadow:0 0 0 1px rgba(0,0,0,1),0 30px 80px -30px rgba(190,255,20,.35),inset 0 1px 0 rgba(255,255,255,.08)}
.rm-caja h1{font-family:var(--font-display);font-weight:800;font-size:30px;letter-spacing:-.025em;margin:0;color:#FFFFFF}
.rm-sub{color:#C9D1C0;font-size:14.5px;margin:8px 0 24px;line-height:1.45;max-width:300px;font-weight:500}
.rm-g{position:relative;width:136px;height:136px;border-radius:50%;border:0;cursor:pointer;overflow:hidden;
 background:radial-gradient(circle at 34% 26%,#FFFFF0 0%,#FFFB8A 12%,#FFF23A 34%,#F0E812 62%,#C9C200 88%,#A39C00 100%);
 box-shadow:0 22px 44px -14px rgba(255,236,40,.6),0 0 0 1px rgba(255,255,255,.18),inset 0 -12px 20px rgba(120,100,0,.45),inset 0 10px 16px rgba(255,255,255,.55);
 transition:transform .16s cubic-bezier(.3,.7,.4,1),box-shadow .16s;-webkit-tap-highlight-color:transparent}
.rm-g:hover{transform:translateY(-2px);box-shadow:0 28px 52px -14px rgba(255,236,40,.7),0 0 0 1px rgba(255,255,255,.22),inset 0 -12px 20px rgba(120,100,0,.45),inset 0 10px 16px rgba(255,255,255,.6)}
.rm-g:active{transform:scale(.93) translateY(2px);box-shadow:0 8px 18px -8px rgba(255,236,40,.5),inset 0 -6px 12px rgba(120,100,0,.5),inset 0 12px 20px rgba(60,70,0,.25)}
.rm-g:disabled{cursor:progress}
.rm-g-brillo{position:absolute;top:7%;left:17%;width:66%;height:40%;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,0));pointer-events:none}
.rm-g-letra{position:relative;width:74%;height:74%;filter:drop-shadow(0 3px 3px rgba(0,0,0,.35))}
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
`;
