"use client"

import { useEffect, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ArrowUpDown } from '@/components/icons'
import { buscarLugares, fijarLugar, miUbicacion, nombreDeAqui, type Lugar, type LngLat } from "@/lib/lugares"
import { haptic } from "@/lib/haptics"
import { CENTRO_MX } from '@/lib/zona';

export type Sugerencia = { id: string; nombre: string; direccion: string; lat: number; lng: number }

interface LocationInputsProps {
  pickup: string
  destination: string
  onPickupChange: (value: string) => void
  onDestinationChange: (value: string) => void
  onSwap: () => void
  cerca?: LngLat
  onElegir?: (campo: 'origen' | 'destino', s: Sugerencia) => void
  onFoco?: (campo: 'origen' | 'destino' | null) => void
}

// Íconos propios, línea delgada (nada de bibliotecas genéricas).
const ICONO: Record<string, JSX.Element> = {
  aeropuerto: <path d="M10.5 3.5c.6-.6 1.6-.6 2.2 0 .4.4.5 1 .3 1.5L11 10l6 3.2v2l-6-1.6-.5 3.6 1.7 1.3v1.6l-3-1-3 1v-1.6l1.7-1.3-.5-3.6-6 1.6v-2L7.3 10 5.2 5c-.2-.5-.1-1.1.3-1.5" transform="translate(2.5 0) scale(.88)" />,
  plaza: <><path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" /><path d="M9 8a3 3 0 0 1 6 0" /></>,
  hospital: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></>,
  escuela: <><path d="M3 9l9-4 9 4-9 4z" /><path d="M7 11v4c2.8 2 7.2 2 10 0v-4" /></>,
  hotel: <><path d="M4 19V6M4 14h16v5M20 14v-2a3 3 0 0 0-3-3h-6v5" /><circle cx="7.5" cy="11" r="1.6" /></>,
  comida: <><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10" /><path d="M16 21V3c2.2 1.4 3 4 3 7h-3" /></>,
  transporte: <><rect x="5" y="4" width="14" height="13" rx="3" /><path d="M5 11h14M8 20l1.5-3M16 20l-1.5-3" /><circle cx="8.5" cy="14" r=".8" /><circle cx="15.5" cy="14" r=".8" /></>,
  calle: <><path d="M8 3 5 21M16 3l3 18" /><path d="M12 4v3M12 10.5v3M12 17v3" /></>,
  zona: <><path d="M4 7l5-2.5 6 2.5 5-2.5v12.5L15 19.5l-6-2.5L4 19.5z" /><path d="M9 4.5v12.5M15 7v12.5" /></>,
  lugar: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  aqui: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /><circle cx="12" cy="12" r="7.5" /></>,
}
function Icono({ tipo }: { tipo: string }) {
  return (
    <span className="rm-lug-ico" aria-hidden>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ICONO[tipo] ?? ICONO.lugar}</svg>
    </span>
  )
}

function Resalta({ texto, q }: { texto: string; q: string }) {
  const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const i = n(texto).indexOf(n(q.trim()))
  if (!q.trim() || i < 0) return <>{texto}</>
  const f = i + q.trim().length
  return <>{texto.slice(0, i)}<mark className="rm-lug-mark">{texto.slice(i, f)}</mark>{texto.slice(f)}</>
}

const distancia = (k?: number) => k == null ? '' : k < 1 ? `${Math.round(k * 1000 / 10) * 10} m` : k < 100 ? `${k.toFixed(k < 10 ? 1 : 0)} km` : ''

export function LocationInputs({ pickup, destination, onPickupChange, onDestinationChange, onSwap, cerca, onElegir, onFoco }: LocationInputsProps) {
  const [activo, setActivo] = useState<'origen' | 'destino' | null>(null)
  const [lista, setLista] = useState<Lugar[]>([])
  const [cargando, setCargando] = useState(false)
  const [buscado, setBuscado] = useState('')
  const [marca, setMarca] = useState(-1)
  const [ubicando, setUbicando] = useState(false)
  const elegido = useRef<string>('')
  const texto = activo === 'origen' ? pickup : activo === 'destino' ? destination : ''
  const ref = cerca ?? CENTRO_MX

  useEffect(() => { onFoco?.(activo) }, [activo, onFoco])
  // Modo búsqueda: mientras escribes una dirección, la hoja sube arriba y solo quedan los campos y las sugerencias.
  useEffect(() => {
    if (!activo) { delete document.body.dataset.buscando; return }
    document.body.dataset.buscando = '1'
    // iPhone mueve la pantalla al abrir el teclado: seguimos la parte visible para que el panel no se meta bajo la hora.
    const vv = window.visualViewport, raiz = document.documentElement
    const ajustar = () => {
      raiz.style.setProperty('--vv-top', `${vv ? vv.offsetTop : 0}px`)
      raiz.style.setProperty('--vv-h', `${vv ? vv.height : window.innerHeight}px`)
    }
    ajustar()
    vv?.addEventListener('resize', ajustar); vv?.addEventListener('scroll', ajustar)
    return () => {
      vv?.removeEventListener('resize', ajustar); vv?.removeEventListener('scroll', ajustar)
      delete document.body.dataset.buscando
      raiz.style.removeProperty('--vv-top'); raiz.style.removeProperty('--vv-h')
    }
  }, [activo])

  useEffect(() => {
    const q = texto.trim()
    if (!activo || q.length < 1 || texto === elegido.current) { setLista([]); setCargando(false); return }
    setCargando(true)
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      try {
        const r = await buscarLugares(q, ref, ctl.signal)
        setLista(r); setBuscado(q); setMarca(-1); setCargando(false)
      } catch { /* cancelada por otra tecla */ }
    }, 160)
    return () => { clearTimeout(t); ctl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto, activo, ref.lat, ref.lng])

  const cerrar = () => { setLista([]); setActivo(null); (document.activeElement as HTMLElement | null)?.blur?.() }

  const poner = (campo: 'origen' | 'destino', etiqueta: string, lat: number, lng: number, id: string) => {
    elegido.current = etiqueta
    if (campo === 'origen') onPickupChange(etiqueta); else onDestinationChange(etiqueta)
    onElegir?.(campo, { id, nombre: etiqueta, direccion: '', lat, lng })
    haptic('exito'); cerrar()
  }

  const elegir = async (l: Lugar) => {
    if (!activo) return
    const campo = activo
    haptic('suave')
    const f = await fijarLugar(l)
    if (!f || f.lat == null || f.lng == null) { haptic('error'); return }
    const etiqueta = f.direccion && !f.direccion.startsWith(f.nombre) ? `${f.nombre}, ${f.direccion}` : (f.direccion || f.nombre)
    poner(campo, etiqueta, f.lat, f.lng, f.id)
  }

  const usarAqui = async () => {
    if (!activo) return
    const campo = activo
    haptic('toque'); setUbicando(true)
    try {
      const c = await miUbicacion()
      const n = await nombreDeAqui(c)
      poner(campo, n.direccion ? `${n.nombre}, ${n.direccion}` : n.nombre, c.lat, c.lng, 'aqui')
    } catch { haptic('error') } finally { setUbicando(false) }
  }

  const teclas = (e: React.KeyboardEvent) => {
    if (!lista.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setMarca(m => Math.min(lista.length - 1, m + 1)); haptic('suave') }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setMarca(m => Math.max(0, m - 1)); haptic('suave') }
    else if (e.key === 'Enter') { e.preventDefault(); elegir(lista[Math.max(0, marca)]) }
    else if (e.key === 'Escape') cerrar()
  }

  const campo = (tipo: 'origen' | 'destino') => {
    const esO = tipo === 'origen'
    const valor = esO ? pickup : destination
    return (
      <div className={`rm-campo-lug ${activo === tipo ? 'is-on' : ''}`}>
        <span className={`rm-punto ${esO ? 'rm-punto--a' : 'rm-punto--b'}`} aria-hidden="true" />
        <label htmlFor={`${tipo}-input`} className="sr-only">{esO ? 'Punto de recogida' : 'Destino'}</label>
        <input
          id={`${tipo}-input`} type="text" autoComplete="off" enterKeyHint="search" spellCheck={false}
          placeholder={esO ? '¿Dónde te recogemos?' : '¿A dónde vas?'}
          value={valor}
          onFocus={() => { setActivo(tipo); haptic('suave') }}
          onBlur={() => setTimeout(() => setActivo(a => (a === tipo ? null : a)), 180)}
          onKeyDown={teclas}
          onChange={(e) => { elegido.current = ''; (esO ? onPickupChange : onDestinationChange)(e.target.value) }}
        />
        {valor && activo === tipo && (
          <button type="button" className="rm-limpiar" aria-label="Borrar" onMouseDown={(e) => e.preventDefault()}
            onClick={() => { elegido.current = ''; (esO ? onPickupChange : onDestinationChange)(''); haptic('suave') }}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
      </div>
    )
  }

  const verLista = !!activo && (lista.length > 0 || cargando || texto.trim().length < 1 || (!cargando && buscado === texto.trim() && lista.length === 0))

  return (
    <div className="rm-busca relative flex flex-col gap-3">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {campo('origen')}
      <motion.button
        onClick={onSwap} type="button"
        className="rm-orb z-10 h-10 w-10" style={{ position: 'absolute', right: 16, top: 34 }}
        whileTap={{ scale: 0.9, rotate: 180 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        aria-label="Intercambiar ubicaciones"
      >
        <ArrowUpDown className="h-5 w-5" />
      </motion.button>
      {campo('destino')}
      <div className="rm-linea-ab" aria-hidden="true" />

      <AnimatePresence>
        {verLista && (
          <motion.div initial={{ opacity: 0, y: -8, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: .99 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }} className="rm-lug" role="listbox" aria-label="Lugares">
            {texto.trim().length < 1 && <button type="button" className="rm-lug-fila rm-lug-aqui" onMouseDown={(e) => e.preventDefault()} onClick={usarAqui}>
              <Icono tipo="aqui" />
              <span className="rm-lug-txt">
                <span className="rm-lug-nom">{ubicando ? 'Buscándote…' : 'Usar mi ubicación actual'}</span>
                <span className="rm-lug-dir">Con el GPS de tu teléfono</span>
              </span>
            </button>}
            <button type="button" className="rm-lug-fila rm-lug-fijar" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { const c = activo; cerrar(); window.dispatchEvent(new CustomEvent('rm-fijar', { detail: { campo: c } })) }}>
              <Icono tipo="aqui" />
              <span className="rm-lug-txt">
                <span className="rm-lug-nom">Fijar en el mapa</span>
                <span className="rm-lug-dir">Mueve el mapa y pon el punto exacto</span>
              </span>
            </button>
            {cargando && lista.length === 0 && [0, 1, 2].map(i => (
              <div key={i} className="rm-lug-fila" aria-hidden><span className="rm-lug-ico rm-sk" /><span className="rm-lug-txt"><span className="rm-sk rm-sk-1" /><span className="rm-sk rm-sk-2" /></span></div>
            ))}
            {lista.map((l, i) => (
              <button key={l.id} type="button" role="option" aria-selected={i === marca}
                className={`rm-lug-fila ${i === marca ? 'is-marca' : ''}`}
                onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setMarca(i)} onClick={() => elegir(l)}>
                <Icono tipo={l.tipo} />
                <span className="rm-lug-txt">
                  <span className="rm-lug-nom"><Resalta texto={l.nombre} q={buscado} /></span>
                  {l.direccion && <span className="rm-lug-dir">{l.direccion}</span>}
                </span>
                {distancia(l.km) && <span className="rm-lug-km">{distancia(l.km)}</span>}
              </button>
            ))}
            {!cargando && texto.trim().length >= 1 && buscado === texto.trim() && lista.length === 0 && (
              <p className="rm-lug-vacio">No encontramos “{texto.trim()}”. Prueba con la calle y la colonia.</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const CSS = `
.rm-p-hoja .rm-campo-lug{background:#171B12;border-color:rgba(198,244,50,.38)}
.rm-p-hoja .rm-campo-lug.is-on{background:#1D2216;border-color:#C6F432}
.rm-p-hoja .rm-campo-lug input{color:#FFFFFF}
.rm-p-hoja .rm-campo-lug input::placeholder{color:#A9B29E}
.rm-p-hoja .rm-lug{background:#11140D;border-color:rgba(198,244,50,.32)}
.rm-p-hoja .rm-lug-nom{color:#FFFFFF}
.rm-p-hoja .rm-lug-dir{color:#BAC3AF}
.rm-p-hoja .rm-lug-mark{color:#D4F75A}
.rm-p-hoja .rm-lug-km{color:#FFFFFF;background:#1D2216}
.rm-campo-lug{position:relative;display:flex;align-items:center;gap:12px;min-height:54px;padding:0 54px 0 16px;border-radius:16px;
 background:var(--surface-2);border:1.5px solid var(--border-hover);transition:border-color .15s,box-shadow .15s,background .15s}
.rm-campo-lug.is-on{border-color:#C6F432;box-shadow:0 0 0 4px rgba(198,244,50,.18),0 10px 24px -12px rgba(0,0,0,.45);background:var(--surface)}
.rm-campo-lug input{flex:1;min-width:0;background:transparent;border:0;outline:none;font-size:16px;font-weight:600;color:var(--text-primary)}
.rm-campo-lug input::placeholder{color:var(--text-muted);font-weight:500}
.rm-punto{width:12px;height:12px;border-radius:50%;flex-shrink:0}
.rm-punto--a{background:radial-gradient(circle at 35% 30%,#F4FF9A,#C6F432 60%,#8FB80A);box-shadow:0 0 0 3px rgba(198,244,50,.18),0 0 12px rgba(198,244,50,.6)}
.rm-punto--b{border-radius:4px;background:radial-gradient(circle at 35% 30%,#4a4f44,#0B0F08);box-shadow:0 0 0 2px #C6F432}
.rm-linea-ab{position:absolute;left:21.5px;top:38px;height:58px;width:2px;border-radius:2px;background:linear-gradient(#C6F432,rgba(198,244,50,.25));pointer-events:none}
.rm-limpiar{position:absolute;right:62px;top:50%;transform:translateY(-50%);width:26px;height:26px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;
 background:var(--surface-3);color:var(--text-secondary)}
.rm-limpiar:active{transform:translateY(-50%) scale(.88)}
.rm-lug{position:relative;z-index:30;overflow:hidden auto;max-height:52vh;border-radius:20px;padding:6px;
 background:var(--surface);border:1px solid var(--border-hover);box-shadow:0 24px 60px -18px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06)}
.rm-lug-fila{width:100%;display:flex;align-items:center;gap:12px;min-height:60px;padding:8px 10px;border:0;border-radius:14px;background:transparent;text-align:left;cursor:pointer;
 color:var(--text-primary);transition:background .12s,transform .12s;-webkit-tap-highlight-color:transparent}
.rm-lug-fila:hover,.rm-lug-fila.is-marca{background:rgba(198,244,50,.10)}
.rm-lug-fila:active{transform:scale(.985);background:rgba(198,244,50,.16)}
.rm-lug-ico{flex-shrink:0;width:40px;height:40px;border-radius:13px;display:grid;place-items:center;color:#E4FF4A;position:relative;overflow:hidden;
 background:radial-gradient(circle at 35% 22%,#5b6152 0%,#1d2219 45%,#050605 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 6px 14px -6px rgba(0,0,0,.6)}
.rm-lug-ico::before{content:'';position:absolute;top:3px;left:18%;width:64%;height:38%;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0))}
.rm-lug-ico svg{position:relative}
.rm-lug-aqui .rm-lug-ico{color:#0B1100;background:radial-gradient(circle at 34% 26%,#FFFFF0 0%,#F4FF8A 18%,#D6F53A 50%,#A9C80C 100%)}
.rm-lug-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.rm-lug-nom{font-size:15px;font-weight:700;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rm-lug-dir{font-size:12.5px;color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rm-lug-mark{background:none;color:var(--accent-text);font-weight:800}
.rm-lug-km{flex-shrink:0;font-size:12px;font-weight:800;color:var(--text-primary);background:var(--surface-2);border:1px solid var(--border-hover);padding:4px 8px;border-radius:999px}
.rm-lug-vacio{margin:0;padding:14px 12px;font-size:13.5px;color:var(--text-secondary)}
.rm-sk{display:block;border-radius:8px;background:linear-gradient(90deg,var(--surface-2) 0%,var(--surface-3) 50%,var(--surface-2) 100%);background-size:200% 100%;animation:rmsk 1.1s linear infinite}
.rm-lug-ico.rm-sk{box-shadow:none}
.rm-sk-1{height:12px;width:62%}.rm-sk-2{height:10px;width:84%;margin-top:6px}
@keyframes rmsk{to{background-position:-200% 0}}
`
