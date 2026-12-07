'use client';
// Plan y estado de cuenta del conductor (Luis 7-dic-2026): $200 MXN a la semana + $10 MXN por servicio captado por la app.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft } from '@/components/icons';
import { BottomNav } from '@/components/layout/BottomNav';

type Cargo = { id: string; tipo: string; concepto: string; monto: string; estado: string; created_at: string };
type Cuenta = { pago_en_linea?: boolean; aprobado: boolean; estado_alta: string; saldo: number; pagado: number; servicios_semana: number; cuota_semanal: number; cuota_servicio: number; cargos: Cargo[] };

const mxn = (n: number) => `$${Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;

export default function PlanConductor() {
  const [c, setC] = useState<Cuenta | null>(null);
  const [cargando, setCargando] = useState(true);
  const [pagando, setPagando] = useState(false);
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('pago');
    if (q === 'ok') setAviso('Pago recibido. Tu saldo se actualiza en cuanto Mercado Pago lo confirma.');
    else if (q === 'pendiente') setAviso('Tu pago está en proceso. Lo verás reflejado al confirmarse.');
    else if (q === 'error') setAviso('El pago no se completó. Puedes intentarlo de nuevo.');
  }, []);
  const pagar = async () => {
    setPagando(true); setAviso('');
    try {
      const r = await fetch('/api/driver/cuenta/pagar', { method: 'POST' }).then(x => x.json());
      if (r.ok && r.url) { window.location.href = r.url; return; }
      setAviso(r.error || 'No se pudo iniciar el pago');
    } catch { setAviso('Sin conexión'); }
    setPagando(false);
  };
  useEffect(() => {
    fetch('/api/driver/cuenta').then(r => r.json()).then(d => { if (d.ok) setC(d.data); }).catch(() => {}).finally(() => setCargando(false));
  }, []);

  return (
    <div className="min-h-screen bg-background pb-24 md:pl-20">
      <div className="safe-top px-4 pt-4 pb-4 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-3">
        <Link href="/driver" className="text-[#8B8B9E] hover:text-white transition-colors" aria-label="Volver"><ArrowLeft size={22} /></Link>
        <h1 className="font-black text-xl">Mi plan</h1>
      </div>

      <div className="px-4 py-6 space-y-4 max-w-xl">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
          className="bg-[#111118] border border-[rgba(198,244,50,0.2)] rounded-3xl overflow-hidden">
          <div className="bg-gradient-to-r from-[rgba(198,244,50,0.15)] to-[rgba(228,245,58,0.06)] px-5 py-4 flex items-center justify-between">
            <div><div className="font-bold text-lg">Plan Conductor</div><div className="text-xs text-[#8B8B9E]">por semana</div></div>
            <div className="text-3xl font-black font-mono text-[#C6F432]">{mxn(c?.cuota_semanal ?? 200)}</div>
          </div>
          <div className="px-5 py-4 space-y-2.5 text-sm">
            <p>• Recibes viajes de la app toda la semana.</p>
            <p>• {mxn(c?.cuota_servicio ?? 10)} por cada servicio captado por la app, sin importar el monto del viaje.</p>
            <p>• El resto del viaje es 100 % tuyo. Sin porcentajes.</p>
          </div>
        </motion.div>

        {cargando ? (
          <div className="h-28 rounded-3xl bg-[#111118] animate-pulse" />
        ) : c && !c.aprobado ? (
          <div className="rounded-2xl border border-[rgba(250,204,21,.35)] bg-[rgba(250,204,21,.08)] px-4 py-3 text-sm text-[#FACC15]">
            Tu cuenta está en revisión. Las cuotas empiezan a correr cuando te aprueben.
          </div>
        ) : c ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#111118] border border-[rgba(255,255,255,0.06)] p-4">
                <div className="text-xs text-[#8B8B9E]">Por pagar</div>
                <div className="text-2xl font-black font-mono text-[#C6F432] mt-1">{mxn(c.saldo)}</div>
              </div>
              <div className="rounded-2xl bg-[#111118] border border-[rgba(255,255,255,0.06)] p-4">
                <div className="text-xs text-[#8B8B9E]">Servicios esta semana</div>
                <div className="text-2xl font-black font-mono mt-1">{c.servicios_semana}</div>
              </div>
            </div>
            {aviso && <p className="text-sm text-[#C6F432] px-1">{aviso}</p>}
            {c.saldo > 0 && c.pago_en_linea && (
              <button onClick={pagar} disabled={pagando}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#C6F432] to-[#E4F53A] text-[#0B1100] font-bold disabled:opacity-60">
                {pagando ? 'Abriendo Mercado Pago…' : `Pagar ${mxn(c.saldo)} con Mercado Pago`}
              </button>
            )}
            <p className="text-xs text-[#8B8B9E] px-1">{c.pago_en_linea ? 'Pagas con tarjeta, transferencia o en tienda con Mercado Pago. También puedes pagar a tu operador y él lo registra.' : 'Paga a tu operador por transferencia o en efectivo; en cuanto lo registra, tu saldo se actualiza aquí.'}</p>
            <div className="rounded-2xl bg-[#111118] border border-[rgba(255,255,255,0.06)] divide-y divide-[rgba(255,255,255,0.05)]">
              {c.cargos.length === 0 && <p className="px-4 py-4 text-sm text-[#8B8B9E]">Aún no tienes movimientos.</p>}
              {c.cargos.map(x => (
                <div key={x.id} className="px-4 py-3 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium">{x.concepto}</div>
                    <div className="text-xs text-[#8B8B9E]">{new Date(x.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })} · {x.estado === 'pendiente' ? 'Por pagar' : x.estado === 'pagado' ? 'Pagado' : 'Condonado'}</div>
                  </div>
                  <div className={`font-mono font-bold ${x.estado === 'pendiente' ? 'text-[#C6F432]' : 'text-[#8B8B9E] line-through'}`}>{mxn(Number(x.monto))}</div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-[#8B8B9E]">Entra con tu cuenta de conductor para ver tu estado de cuenta.</p>
        )}
      </div>
      <BottomNav role="driver" />
    </div>
  );
}
