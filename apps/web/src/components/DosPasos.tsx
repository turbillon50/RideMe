'use client';
// Verificación en dos pasos con app autenticadora (Clerk TOTP) + códigos de respaldo.
import { useEffect, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { motion, AnimatePresence } from 'framer-motion';
import { haptic } from '@/lib/haptics';

type Paso = 'apagado' | 'qr' | 'respaldo' | 'activo';

export function DosPasos() {
  const { user } = useUser();
  const [paso, setPaso] = useState<Paso>('apagado');
  const [qr, setQr] = useState('');
  const [secreto, setSecreto] = useState('');
  const [codigo, setCodigo] = useState('');
  const [respaldo, setRespaldo] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (user?.totpEnabled && paso === 'apagado') setPaso('activo'); }, [user?.totpEnabled, paso]);

  const empezar = async () => {
    if (!user || ocupado) return;
    setOcupado(true); setError(''); haptic('toque');
    try {
      const t = await user.createTOTP();
      setSecreto(t.secret || '');
      const QR = (await import('qrcode')).default;
      setQr(await QR.toString(t.uri || '', { type: 'svg', margin: 1, color: { dark: '#000000', light: '#FFFFFF' } }));
      setPaso('qr');
    } catch (e: any) { setError(e?.errors?.[0]?.longMessage || 'No se pudo empezar. Intenta otra vez.'); }
    finally { setOcupado(false); }
  };

  const verificar = async () => {
    if (!user || codigo.length !== 6 || ocupado) return;
    setOcupado(true); setError('');
    try {
      await user.verifyTOTP({ code: codigo });
      const b = await user.createBackupCode();
      setRespaldo(b.codes || []);
      await user.reload();
      setPaso('respaldo'); haptic('exito');
    } catch { setError('Ese código no coincide. Escribe el que muestra tu app ahorita.'); haptic('error'); }
    finally { setOcupado(false); }
  };

  const apagar = async () => {
    if (!user || ocupado) return;
    setOcupado(true); setError('');
    try { await user.disableTOTP(); await user.reload(); setPaso('apagado'); haptic('toque'); }
    catch (e: any) { setError(e?.errors?.[0]?.longMessage || 'No se pudo apagar.'); }
    finally { setOcupado(false); }
  };

  return (
    <div className="rm-2p">
      <div className="rm-2p-fila">
        <div style={{ flex: 1 }}>
          <p className="rm-2p-t">Verificación en dos pasos</p>
          <p className="rm-2p-d">{paso === 'activo' ? 'Activa. Al entrar te pedimos el código de tu app.' : 'Además de tu contraseña, un código de tu app autenticadora.'}</p>
        </div>
        {paso === 'apagado' && <button type="button" className="rm-2p-btn" onClick={empezar} disabled={ocupado}>{ocupado ? 'Un momento…' : 'Activar'}</button>}
        {paso === 'activo' && <button type="button" className="rm-2p-btn rm-2p-btn--sec" onClick={apagar} disabled={ocupado}>Apagar</button>}
      </div>

      <AnimatePresence initial={false}>
        {paso === 'qr' && (
          <motion.div key="qr" className="rm-2p-caja" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            <p className="rm-2p-d">1. Abre Google Authenticator, 1Password o tu app de códigos y escanea esto.</p>
            <div className="rm-2p-qr" dangerouslySetInnerHTML={{ __html: qr }} />
            {secreto && <p className="rm-2p-d">¿No puedes escanear? Escribe esta clave: <b className="rm-2p-sec">{secreto}</b></p>}
            <p className="rm-2p-d">2. Escribe los 6 dígitos que te muestra.</p>
            <div className="rm-2p-fila">
              <input className="rm-2p-in" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" autoComplete="one-time-code" placeholder="000000" />
              <button type="button" className="rm-2p-btn" onClick={verificar} disabled={codigo.length !== 6 || ocupado}>{ocupado ? '…' : 'Confirmar'}</button>
            </div>
          </motion.div>
        )}
        {paso === 'respaldo' && (
          <motion.div key="resp" className="rm-2p-caja" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            <p className="rm-2p-t" style={{ color: '#D6FF3A' }}>Listo, quedó activa.</p>
            <p className="rm-2p-d">Guarda estos códigos de respaldo. Cada uno sirve una vez si pierdes tu teléfono.</p>
            <div className="rm-2p-codigos">{respaldo.map((c) => <code key={c}>{c}</code>)}</div>
            <div className="rm-2p-fila">
              <button type="button" className="rm-2p-btn rm-2p-btn--sec" onClick={() => { navigator.clipboard?.writeText(respaldo.join('\n')); haptic('exito'); }}>Copiar</button>
              <button type="button" className="rm-2p-btn" onClick={() => setPaso('activo')}>Ya los guardé</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {error && <p className="rm-2p-e" role="alert">{error}</p>}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
    </div>
  );
}

const CSS = `
.rm-2p{padding:13px 16px;border-top:1px solid rgba(198,244,50,.26)}
.rm-2p-fila{display:flex;align-items:center;gap:10px}
.rm-2p-t{margin:0;color:#FFFFFF;font-size:13.5px;font-weight:600}
.rm-2p-d{margin:3px 0 0;color:#C4CEBC;font-size:12px;line-height:1.45}
.rm-2p-sec{color:#FFFFFF;font-family:ui-monospace,monospace;letter-spacing:.06em;word-break:break-all}
.rm-2p-btn{flex-shrink:0;min-height:38px;padding:0 16px;border:0;border-radius:999px;cursor:pointer;color:#000;font-weight:800;font-size:13px;
 background:linear-gradient(180deg,#F6FF8A,#D6F53A 50%,#B5D514);box-shadow:0 6px 14px -6px rgba(198,244,50,.7),inset 0 1px 0 rgba(255,255,255,.7),inset 0 -2px 0 rgba(60,90,0,.35)}
.rm-2p-btn--sec{color:#FFFFFF;background:radial-gradient(120% 140% at 30% 0%,#4a4a4a,#141414 45%,#000);box-shadow:0 0 0 1px rgba(198,244,50,.4),inset 0 -3px 6px rgba(0,0,0,.7),inset 0 1px 1px rgba(255,255,255,.25)}
.rm-2p-btn:disabled{opacity:.55;cursor:default}
.rm-2p-caja{overflow:hidden;display:flex;flex-direction:column;gap:8px;margin-top:12px}
.rm-2p-qr{width:168px;height:168px;padding:8px;border-radius:14px;background:#fff;align-self:center}
.rm-2p-qr svg{width:100%;height:100%}
.rm-2p-in{flex:1;min-width:0;min-height:44px;padding:0 14px;border-radius:14px;background:#000;border:1px solid rgba(198,244,50,.45);color:#fff;font-size:20px;font-weight:800;letter-spacing:.3em;text-align:center;box-shadow:inset 0 3px 8px rgba(0,0,0,.9)}
.rm-2p-codigos{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
.rm-2p-codigos code{padding:8px;border-radius:10px;background:#000;border:1px solid rgba(255,255,255,.14);color:#fff;font-size:13.5px;text-align:center;letter-spacing:.08em}
.rm-2p-e{margin:8px 0 0;color:#FF6B5E;font-size:12.5px;font-weight:600}
`;
