'use client';

import { useEffect, useState } from 'react';
import { inputCls } from '@/components/admin/ui';

type Tour = { codigo: string; titulo: string; precio?: number; calificacion?: number; resenas?: number; duracion?: string; foto?: string; url: string; destino?: string; lat?: number; lng?: number; km?: number; activo?: boolean };

const ZONAS = [
  { n: 'Mérida', lat: 20.9674, lng: -89.5926 },
  { n: 'Cancún', lat: 21.1619, lng: -86.8515 },
  { n: 'Playa del Carmen', lat: 20.6296, lng: -87.0739 },
  { n: 'Tulum', lat: 20.2114, lng: -87.4654 },
  { n: 'CDMX', lat: 19.4326, lng: -99.1332 },
];

function Cal({ t }: { t: Tour }) {
  return (
    <p className="text-xs text-muted-foreground">
      {t.calificacion ? <b className="text-foreground">{t.calificacion.toFixed(1)}</b> : 'Sin calificación'}
      {t.resenas ? ` · ${t.resenas} reseñas` : ''}{t.duracion ? ` · ${t.duracion}` : ''}
      {t.precio ? ` · desde $${t.precio.toLocaleString('es-MX')}` : ''}
    </p>
  );
}

export default function AliadosPage() {
  const [centro, setCentro] = useState(ZONAS[0]);
  const [radio, setRadio] = useState(40);
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<Tour[]>([]);
  const [destinos, setDestinos] = useState<{ nombre: string; km: number }[]>([]);
  const [curados, setCurados] = useState<Tour[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState('');
  const [soloBuenos, setSoloBuenos] = useState(true);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [sugeridas, setSugeridas] = useState<Record<string, string>>({});
  const [conIA, setConIA] = useState(true);

  const cargar = () => fetch('/api/admin/aliados', { cache: 'no-store' }).then((r) => r.json()).then((d) => setCurados(d.curados || [])).catch(() => {});
  useEffect(() => { cargar(); }, []);

  const buscar = async () => {
    setBuscando(true); setError('');
    try {
      const r = await fetch(`/api/admin/aliados?lat=${centro.lat}&lng=${centro.lng}&radio=${radio}&q=${encodeURIComponent(q)}&desde=${desde}&hasta=${hasta}&ia=${conIA ? 1 : 0}`, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'No se pudo buscar');
      setResultados(d.tours || []); setDestinos(d.destinos || []); setCurados(d.curados || []);
      setSugeridas(Object.fromEntries((d.sugeridas || []).map((x: any) => [x.codigo, x.motivo])));
    } catch (e: any) { setError(e.message); } finally { setBuscando(false); }
  };
  const miUbicacion = () => navigator.geolocation?.getCurrentPosition((p) => setCentro({ n: 'Mi ubicación', lat: p.coords.latitude, lng: p.coords.longitude }));
  const agregar = async (t: Tour) => { await fetch('/api/admin/aliados', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(t) }); cargar(); };
  const alternar = async (t: Tour) => { await fetch('/api/admin/aliados', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo: t.codigo, activo: !t.activo }) }); cargar(); };
  const quitar = async (t: Tour) => { await fetch(`/api/admin/aliados?codigo=${encodeURIComponent(t.codigo)}`, { method: 'DELETE' }); cargar(); };

  const yaEsta = new Set(curados.map((c) => c.codigo));
  const visibles = resultados.filter((t) => sugeridas[t.codigo] || !soloBuenos || ((t.calificacion || 0) >= 4.5 && (t.resenas || 0) >= 20))
    .sort((a, b) => (sugeridas[b.codigo] ? 1 : 0) - (sugeridas[a.codigo] ? 1 : 0));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Aliados · Experiencias</h1>
        <p className="text-sm text-muted-foreground">Busca en el catálogo de Viator por zona y radio. Solo lo que agregues aquí aparece en la app; cada reserva lleva tu liga de afiliado.</p>
      </div>

      <section className="rounded-xl border border-white/5 bg-surface p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {ZONAS.map((z) => (
            <button key={z.n} onClick={() => setCentro(z)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${centro.n === z.n ? 'bg-primary text-black' : 'bg-surface-2 text-foreground'}`}>{z.n}</button>
          ))}
          <button onClick={miUbicacion} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${centro.n === 'Mi ubicación' ? 'bg-primary text-black' : 'bg-surface-2 text-foreground'}`}>Mi ubicación</button>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_260px_auto] md:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Qué buscas (opcional)</span>
            <input className={`${inputCls} w-full`} placeholder="cenotes, Chichén Itzá, cocina, nado con tortugas…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && buscar()} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Radio: {radio} km</span>
            <input type="range" min={5} max={200} step={5} value={radio} onChange={(e) => setRadio(Number(e.target.value))} className="w-full accent-[#C6F432]" />
          </label>
          <button onClick={buscar} disabled={buscando} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60">{buscando ? 'Buscando…' : 'Buscar'}</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 md:max-w-md">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Desde</span>
            <input type="date" className={`${inputCls} w-full`} value={desde} onChange={(e) => { setDesde(e.target.value); if (!hasta || e.target.value > hasta) setHasta(e.target.value); }} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Hasta</span>
            <input type="date" className={`${inputCls} w-full`} value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={conIA} onChange={(e) => setConIA(e.target.checked)} /> Que la IA proponga las mejores (Nemotron)
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={soloBuenos} onChange={(e) => setSoloBuenos(e.target.checked)} /> Solo 4.5+ con 20+ reseñas
        </label>
        {destinos.length > 0 && <p className="text-xs text-muted-foreground">Zonas de Viator dentro del radio: {destinos.map((d) => `${d.nombre} (${d.km} km)`).join(' · ')}</p>}
        {error && <p className="text-sm text-rose-400">{error}</p>}
      </section>

      {resultados.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Catálogo ({visibles.length} de {resultados.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibles.map((t) => (
              <div key={t.codigo} className={`overflow-hidden rounded-xl border bg-surface ${sugeridas[t.codigo] ? 'border-primary/60' : 'border-white/5'}`}>
                {t.foto && <img src={t.foto} alt="" className="h-36 w-full object-cover" loading="lazy" />}
                <div className="space-y-1.5 p-3">
                  <a href={t.url} target="_blank" rel="noreferrer" className="block text-sm font-semibold leading-snug hover:underline">{t.titulo}</a>
                  <Cal t={t} />
                  {sugeridas[t.codigo] && <p className="text-xs font-semibold text-primary">Propuesta IA: {sugeridas[t.codigo]}</p>}
                  <p className="text-xs text-muted-foreground">{t.destino}{t.km != null ? ` · ${t.km} km` : ''}</p>
                  {yaEsta.has(t.codigo)
                    ? <p className="pt-1 text-xs font-bold text-primary">Ya está en la app</p>
                    : <button onClick={() => agregar(t)} className="mt-1 w-full rounded-lg bg-primary py-2 text-sm font-bold text-black">Agregar a la app</button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">En la app ({curados.filter((c) => c.activo).length} activas)</h2>
        {curados.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay experiencias. Busca arriba y agrega las que quieras mostrar.</p>}
        <div className="space-y-2">
          {curados.map((t) => (
            <div key={t.codigo} className={`flex items-center gap-3 rounded-xl border border-white/5 bg-surface p-2 ${t.activo ? '' : 'opacity-50'}`}>
              {t.foto && <img src={t.foto} alt="" className="h-14 w-20 flex-none rounded-lg object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{t.titulo}</p>
                <Cal t={t} />
                <p className="text-xs text-muted-foreground">{t.destino}</p>
              </div>
              <button onClick={() => alternar(t)} className="rounded-lg bg-surface-2 px-3 py-1.5 text-xs font-semibold">{t.activo ? 'Ocultar' : 'Mostrar'}</button>
              <button onClick={() => quitar(t)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-400">Quitar</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
