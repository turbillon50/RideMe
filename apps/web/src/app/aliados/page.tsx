'use client';
// Aliados de RideMe: catálogo real de los proveedores conectados (Viator, Ticketmaster, Reloadly).
// Se ve con el puro link, sin cuenta. Las compras van por la liga oficial de cada aliado.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type Prov = 'viator' | 'ticketmaster' | 'reloadly';
type Resumen = { viator: number; ticketmaster: number; ticketmasterNacional?: boolean; reloadly: number };
type Tour = { codigo?: string; titulo: string; precio?: number; calificacion?: number; resenas?: number; duracion?: string; foto?: string; url: string; destino?: string; km?: number };
type Evento = { id: string; nombre: string; fecha?: string; hora?: string; lugar?: string; ciudad?: string; foto?: string; url: string; desde?: number; moneda?: string; km?: number; tipo?: string };
type Operador = { id: number; nombre: string; logo?: string; montos: number[]; min?: number; max?: number; moneda?: string; datos: boolean; paquetes: { monto: number; texto: string }[] };

const PROVS: { id: Prov; nombre: string; que: string }[] = [
  { id: 'viator', nombre: 'Viator', que: 'Tours y experiencias' },
  { id: 'ticketmaster', nombre: 'Ticketmaster', que: 'Conciertos y eventos' },
  { id: 'reloadly', nombre: 'Reloadly', que: 'Recargas de celular' },
];
const RADIOS = [15, 60, 150, 300];
const n = (x?: number) => (x ?? 0).toLocaleString('es-MX');
const fechaTxt = (f?: string) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

export default function AliadosPage() {
  const router = useRouter();
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [lugar, setLugar] = useState('Ubicándote…');
  const [radio, setRadio] = useState(60);
  const [prov, setProv] = useState<Prov>('viator');
  const [q, setQ] = useState('');
  const [buscar, setBuscar] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [res, setRes] = useState<Resumen | null>(null);
  const [datos, setDatos] = useState<any>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const p = new URLSearchParams(location.search).get('p') as Prov | null;
    if (p && PROVS.some((x) => x.id === p)) setProv(p);
    const fallback = () => { setPos({ lat: 21.1619, lng: -86.8515 }); setLugar('Cancún'); };
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition(
      (g) => { setPos({ lat: g.coords.latitude, lng: g.coords.longitude }); setLugar('Cerca de ti'); },
      fallback, { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  }, []);

  const base = useMemo(() => (pos ? `lat=${pos.lat}&lng=${pos.lng}&radio=${radio}` : ''), [pos, radio]);

  useEffect(() => {
    if (!base) return;
    setRes(null);
    fetch(`/api/aliados/catalogo?p=resumen&${base}`).then((r) => r.json()).then(setRes).catch(() => {});
  }, [base]);

  useEffect(() => {
    if (!base) return;
    setCargando(true); setError(''); setDatos(null);
    const extra = prov === 'reloadly' ? '' : `&q=${encodeURIComponent(buscar)}&desde=${desde}&hasta=${hasta}`;
    fetch(`/api/aliados/catalogo?p=${prov}&${base}${extra}`)
      .then((r) => r.json()).then((d) => { if (d.error) setError(d.error); else setDatos(d); })
      .catch(() => setError('No se pudo cargar el catálogo'))
      .finally(() => setCargando(false));
  }, [base, prov, buscar, desde, hasta]);

  const conteo = (p: Prov) => (res ? (p === 'viator' ? res.viator : p === 'ticketmaster' ? res.ticketmaster : res.reloadly) : null);

  return (
    <main className="ali">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <header className="ali-top">
        <button type="button" className="ali-atras" aria-label="Regresar" onClick={() => (history.length > 1 ? router.back() : router.push('/app'))}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M15 5l-7 7 7 7" /></svg>
          <span>Atrás</span>
        </button>
        <span className="ali-lugar">{lugar} · {radio} km</span>
      </header>

      <section className="ali-hero">
        <p className="ali-pre">Aliados RideMe</p>
        <h1>Todo lo que hay a tu alrededor</h1>
        <p className="ali-sub">Experiencias, eventos y recargas de nuestros aliados oficiales. Reservas y pagos directo con cada uno.</p>
      </section>

      <div className="ali-provs" role="tablist">
        {PROVS.map((p) => {
          const c = conteo(p.id);
          return (
            <button key={p.id} role="tab" aria-selected={prov === p.id} data-on={prov === p.id ? '1' : '0'} className="ali-prov" onClick={() => setProv(p.id)}>
              <b>{c == null ? <i className="ali-sk ali-sk-n" /> : n(c)}</b>
              <span className="ali-prov-n">{p.nombre}</span>
              <small>{p.id === 'ticketmaster' && res?.ticketmasterNacional ? 'Eventos en México' : p.id === 'reloadly' ? 'Compañías en México' : p.que}</small>
            </button>
          );
        })}
      </div>

      {prov !== 'reloadly' && (
        <div className="ali-filtros">
          <div className="ali-radios">
            {RADIOS.map((r) => <button key={r} type="button" data-on={radio === r ? '1' : '0'} onClick={() => setRadio(r)}>{r} km</button>)}
          </div>
          <form className="ali-buscar" onSubmit={(e) => { e.preventDefault(); setBuscar(q); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={prov === 'viator' ? 'Cenotes, Chichén Itzá, snorkel…' : 'Artista, equipo, festival…'} aria-label="Buscar" />
            <button type="submit">Buscar</button>
          </form>
          <div className="ali-fechas">
            <label>Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
            <label>Hasta<input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></label>
            {(desde || hasta || buscar) && <button type="button" className="ali-limpiar" onClick={() => { setDesde(''); setHasta(''); setQ(''); setBuscar(''); }}>Limpiar</button>}
          </div>
        </div>
      )}

      {error && <p className="ali-error">{error}</p>}

      {prov === 'viator' && (
        <>
          {datos?.destinos?.length > 0 && (
            <div className="ali-dest">
              {datos.destinos.filter((d: any) => d.total > 0).map((d: any) => <span key={d.nombre}>{d.nombre} <b>{n(d.total)}</b></span>)}
            </div>
          )}
          <div className="ali-grid">
            {cargando ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="ali-card ali-sk-card" />) :
              (datos?.tours || []).map((t: Tour) => (
                <a key={t.codigo || t.url} href={t.url} target="_blank" rel="noopener" className="ali-card">
                  {t.foto ? <img src={t.foto} alt="" loading="lazy" /> : <div className="ali-sinfoto" />}
                  <div className="ali-card-c">
                    <p className="ali-card-t">{t.titulo}</p>
                    <p className="ali-card-m">
                      {t.calificacion ? <><b>{t.calificacion.toFixed(1)}</b> ({n(t.resenas)})</> : null}
                      {t.duracion ? <span> · {t.duracion}</span> : null}
                      {t.destino ? <span> · {t.destino}</span> : null}
                    </p>
                    <p className="ali-card-p"><em>{t.precio ? <>Desde <b>${n(t.precio)}</b> MXN</> : 'Ver precio'}</em><span>Reservar</span></p>
                  </div>
                </a>
              ))}
          </div>
          {!cargando && !error && !(datos?.tours || []).length && <p className="ali-vacio">Sin experiencias en este radio. Prueba con más kilómetros.</p>}
          <p className="ali-legal">Reservas y pagos seguros con Viator, una empresa de Tripadvisor.</p>
        </>
      )}

      {prov === 'ticketmaster' && (
        <>
          {datos?.nacional && <p className="ali-aviso">No hay eventos en {radio} km. Te mostramos los de todo México.</p>}
          <div className="ali-grid">
            {cargando ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="ali-card ali-sk-card" />) :
              (datos?.eventos || []).map((e: Evento) => (
                <a key={e.id} href={e.url} target="_blank" rel="noopener" className="ali-card">
                  {e.foto ? <img src={e.foto} alt="" loading="lazy" /> : <div className="ali-sinfoto" />}
                  <div className="ali-card-c">
                    <p className="ali-card-f">{fechaTxt(e.fecha)}{e.hora ? ` · ${e.hora}` : ''}</p>
                    <p className="ali-card-t">{e.nombre}</p>
                    <p className="ali-card-m">{[e.lugar, e.ciudad].filter(Boolean).join(' · ')}{e.km != null ? ` · ${n(e.km)} km` : ''}</p>
                    <p className="ali-card-p"><em>{e.desde ? <>Desde <b>${n(Math.round(e.desde))}</b> {e.moneda}</> : e.tipo || 'Evento'}</em><span>Boletos</span></p>
                  </div>
                </a>
              ))}
          </div>
          {!cargando && !error && !(datos?.eventos || []).length && <p className="ali-vacio">Sin eventos con esos filtros.</p>}
          <p className="ali-legal">Boletos oficiales de Ticketmaster.</p>
        </>
      )}

      {prov === 'reloadly' && (
        <>
          <div className="ali-ops">
            {cargando ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="ali-op ali-sk-card" style={{ height: 120 }} />) :
              (datos?.operadores || []).map((o: Operador) => (
                <div key={o.id} className="ali-op">
                  <div className="ali-op-h">
                    {o.logo ? <img src={o.logo} alt="" /> : <span className="ali-op-i">{o.nombre[0]}</span>}
                    <div><b>{o.nombre}</b><small>{o.datos ? 'Paquetes de datos' : 'Tiempo aire'}{o.moneda ? ` · ${o.moneda}` : ''}</small></div>
                  </div>
                  <div className="ali-montos">
                    {(o.paquetes.length ? o.paquetes.map((p) => p.monto) : o.montos).slice(0, 8).map((m) => <span key={m}>${n(Math.round(m))}</span>)}
                    {!o.montos.length && !o.paquetes.length && o.min != null && <span>${n(Math.round(o.min))} a ${n(Math.round(o.max ?? o.min))}</span>}
                  </div>
                </div>
              ))}
          </div>
          <p className="ali-legal">Recargas al instante con Reloadly. Muy pronto podrás pagarlas aquí mismo.</p>
        </>
      )}

      <section className="ali-pronto">
        <p className="ali-pre">Muy pronto</p>
        <div><span>Vuelos</span><span>Hoteles</span><span>Tarjetas de regalo</span></div>
      </section>
    </main>
  );
}

const CSS = `
.ali{min-height:100dvh;background:#0A0C08;color:#fff;font-family:var(--font-body);padding:0 16px calc(env(safe-area-inset-bottom) + 40px);max-width:980px;margin:0 auto}
.ali-top{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 -16px;padding:calc(env(safe-area-inset-top) + 10px) 16px 10px;background:rgba(10,12,8,.94);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border-bottom:1px solid rgba(198,244,50,.1)}
.ali-atras{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px 0 12px;border-radius:999px;border:1px solid rgba(198,244,50,.22);background:#141810;color:#fff;font-weight:700;font-size:15px}
.ali-lugar{color:#AEB8A5;font-size:13px;font-weight:600}
.ali-hero{padding:22px 2px 14px}
.ali-pre{margin:0 0 6px;color:#C6F432;font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
.ali-hero h1{margin:0;font-family:var(--font-display);font-size:30px;line-height:1.05;font-weight:800;letter-spacing:-.03em}
.ali-sub{margin:10px 0 0;color:#AEB8A5;font-size:14.5px;line-height:1.45;max-width:560px}
.ali-provs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0 14px}
.ali-prov{text-align:left;padding:12px 12px 11px;border-radius:18px;border:1px solid rgba(255,255,255,.08);background:#12150F;color:#fff;display:flex;flex-direction:column;gap:2px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06);transition:transform .15s,border-color .2s}
.ali-prov:active{transform:scale(.97)}
.ali-prov[data-on="1"]{border-color:rgba(198,244,50,.55);background:linear-gradient(180deg,#1A2112,#12150F)}
.ali-prov b{font-family:var(--font-display);font-size:24px;font-weight:800;letter-spacing:-.02em;min-height:30px;display:flex;align-items:center}
.ali-prov-n{font-weight:800;font-size:14px}
.ali-prov small{color:#98A28F;font-size:11.5px;line-height:1.25}
.ali-filtros{display:grid;gap:10px;margin-bottom:12px}
.ali-radios{display:flex;gap:6px;overflow-x:auto}
.ali-radios button{flex:1;min-height:38px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#12150F;color:#D9E0D2;font-weight:700;font-size:13px;white-space:nowrap;padding:0 10px}
.ali-radios button[data-on="1"]{background:#C6F432;color:#0B1100;border-color:#C6F432}
.ali-buscar{display:flex;gap:8px}
.ali-buscar input{flex:1;min-width:0;height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:#000;color:#fff;padding:0 14px;font-size:16px;outline:none}
.ali-buscar input:focus{border-color:rgba(198,244,50,.6)}
.ali-buscar button{height:46px;padding:0 18px;border-radius:14px;border:0;background:#C6F432;color:#0B1100;font-weight:800}
.ali-fechas{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}
.ali-fechas label{flex:1;min-width:130px;display:grid;gap:4px;color:#98A28F;font-size:12px;font-weight:700}
.ali-fechas input{height:42px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#000;color:#fff;padding:0 10px;font-size:15px;color-scheme:dark}
.ali-limpiar{height:42px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:transparent;color:#fff;font-weight:700}
.ali-dest{display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding-bottom:2px}
.ali-dest span{white-space:nowrap;font-size:12.5px;color:#D9E0D2;padding:6px 10px;border-radius:999px;background:#12150F;border:1px solid rgba(255,255,255,.08)}
.ali-dest b{color:#C6F432}
.ali-grid{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:640px){.ali-grid{grid-template-columns:repeat(2,1fr)}}
@media(min-width:900px){.ali-grid{grid-template-columns:repeat(3,1fr)}}
.ali-card{display:flex;flex-direction:column;border-radius:20px;overflow:hidden;background:#12150F;border:1px solid rgba(255,255,255,.07);color:#fff;text-decoration:none;box-shadow:0 14px 30px -18px rgba(0,0,0,.8);transition:transform .15s}
.ali-card:active{transform:scale(.985)}
.ali-card img,.ali-sinfoto{width:100%;aspect-ratio:16/9;object-fit:cover;background:#1B2016}
.ali-card-c{padding:12px 14px 14px;display:grid;gap:5px}
.ali-card-f{margin:0;color:#C6F432;font-size:12px;font-weight:800;text-transform:capitalize}
.ali-card-t{margin:0;font-weight:800;font-size:15.5px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ali-card-m{margin:0;color:#98A28F;font-size:12.5px}
.ali-card-m b{color:#fff}
.ali-card-p{margin:4px 0 0;display:flex;align-items:center;justify-content:space-between;font-size:13.5px;color:#D9E0D2}
.ali-card-p em{font-style:normal}
.ali-card-p b{color:#fff;font-size:15px}
.ali-card-p span{padding:7px 12px;border-radius:10px;background:rgba(198,244,50,.12);color:#D6FF3A;font-weight:800;font-size:12.5px}
.ali-ops{display:grid;grid-template-columns:1fr;gap:10px}
@media(min-width:640px){.ali-ops{grid-template-columns:repeat(2,1fr)}}
.ali-op{padding:14px;border-radius:18px;background:#12150F;border:1px solid rgba(255,255,255,.07)}
.ali-op-h{display:flex;gap:12px;align-items:center}
.ali-op-h img,.ali-op-i{width:46px;height:46px;border-radius:12px;object-fit:contain;background:#fff;display:grid;place-items:center;color:#000;font-weight:800}
.ali-op-h b{display:block;font-size:15px}
.ali-op-h small{color:#98A28F;font-size:12px}
.ali-montos{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.ali-montos span{padding:6px 10px;border-radius:10px;background:#000;border:1px solid rgba(255,255,255,.1);font-size:13px;font-weight:700}
.ali-legal{margin:16px 2px 0;color:#7E8876;font-size:12px}
.ali-aviso{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:#151A10;border:1px solid rgba(198,244,50,.2);color:#D9E0D2;font-size:13px}
.ali-error,.ali-vacio{color:#D9E0D2;font-size:14px;padding:16px 2px}
.ali-pronto{margin-top:26px;padding:16px;border-radius:18px;border:1px dashed rgba(255,255,255,.14)}
.ali-pronto div{display:flex;flex-wrap:wrap;gap:8px}
.ali-pronto span{padding:8px 12px;border-radius:12px;background:#12150F;color:#D9E0D2;font-size:13px;font-weight:700}
.ali-sk,.ali-sk-card{background:linear-gradient(90deg,#14180F 0%,#1E2417 50%,#14180F 100%);background-size:200% 100%;animation:aliSk 1.2s linear infinite}
.ali-sk-n{display:inline-block;width:56px;height:22px;border-radius:8px}
.ali-sk-card{min-height:250px;border-radius:20px}
@keyframes aliSk{to{background-position:-200% 0}}
`;
