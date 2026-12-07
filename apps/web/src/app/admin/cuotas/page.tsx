'use client';
// Cuotas de conductores (Luis 7-dic-2026): $200 MXN por semana + $10 MXN por servicio. El operador registra los pagos aquí.
import { useCallback, useEffect, useState } from 'react';
import { TableShell, Th, Td, btnCls, inputCls } from '@/components/admin/ui';

const mxn = (n: number) => `$${Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;

export default function AdminCuotas() {
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ref, setRef] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/admin/cuotas').then(async r => {
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok) throw new Error(r.status === 403 || r.status === 401 || r.status === 404 || !j ? 'Entra con tu cuenta de administrador para ver y cobrar las cuotas.' : (j.error || 'No se pudo cargar'));
      setRows(j.data.conductores); setTotal(j.data.por_cobrar); setError(null);
    }).catch(e => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const liquidar = async (driverId: string, accion: 'pagar' | 'condonar') => {
    setOcupado(driverId);
    await fetch('/api/admin/cuotas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ driverId, accion, referencia: ref[driverId] || '' }) });
    setOcupado(null); load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Cuotas de conductores</h1>
        <p className="text-sm text-muted-foreground">$200 a la semana por conductor aprobado y $10 por cada servicio captado por la app. Registra aquí lo que te pagan.</p>
      </div>
      <div className="rounded-2xl border border-border bg-surface px-5 py-4 inline-block">
        <div className="text-xs text-muted-foreground">Por cobrar</div>
        <div className="text-3xl font-black font-mono text-primary">{mxn(total)}</div>
      </div>
      {error && <p className="text-sm text-muted-foreground">{error}</p>}
      <TableShell>
        <thead><tr><Th>Conductor</Th><Th>Servicios</Th><Th>Pagado</Th><Th>Por pagar</Th><Th>Registrar pago</Th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><Td>Aún no hay conductores aprobados.</Td></tr>}
          {rows.map(r => (
            <tr key={r.id}>
              <Td><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.phone || r.email}</div></Td>
              <Td>{r.servicios}</Td>
              <Td>{mxn(r.pagado)}</Td>
              <Td><span className={r.saldo > 0 ? 'font-bold text-primary' : 'text-muted-foreground'}>{mxn(r.saldo)}</span></Td>
              <Td>
                {r.saldo > 0 ? (
                  <div className="flex flex-wrap gap-2 items-center">
                    <input className={inputCls} placeholder="Referencia (opcional)" value={ref[r.id] || ''} onChange={e => setRef({ ...ref, [r.id]: e.target.value })} />
                    <button className={btnCls + ' bg-primary text-[#0B1100] font-bold'} disabled={ocupado === r.id} onClick={() => liquidar(r.id, 'pagar')}>Pagó {mxn(r.saldo)}</button>
                    <button className="text-xs text-muted-foreground underline" disabled={ocupado === r.id} onClick={() => liquidar(r.id, 'condonar')}>Condonar</button>
                  </div>
                ) : <span className="text-xs text-muted-foreground">Al corriente</span>}
              </Td>
            </tr>
          ))}
        </tbody>
      </TableShell>
    </div>
  );
}
