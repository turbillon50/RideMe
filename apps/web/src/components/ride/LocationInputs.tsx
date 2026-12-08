"use client"

import { useEffect, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ArrowUpDown } from '@/components/icons'
import { sugerir, type Sugerencia, type LngLat } from "@/lib/mapbox"
import { haptic } from "@/lib/haptics"

interface LocationInputsProps {
  pickup: string
  destination: string
  onPickupChange: (value: string) => void
  onDestinationChange: (value: string) => void
  onSwap: () => void
  cerca?: LngLat
  onElegir?: (campo: 'origen' | 'destino', s: Sugerencia) => void
}

// Origen y destino con sugerencias de lugares reales mientras escribes (aeropuerto, plazas, calles).
export function LocationInputs({ pickup, destination, onPickupChange, onDestinationChange, onSwap, cerca, onElegir }: LocationInputsProps) {
  const [activo, setActivo] = useState<'origen' | 'destino' | null>(null)
  const [lista, setLista] = useState<Sugerencia[]>([])
  const [cargando, setCargando] = useState(false)
  const elegido = useRef<string>('')
  const texto = activo === 'origen' ? pickup : activo === 'destino' ? destination : ''

  useEffect(() => {
    if (!activo || texto.trim().length < 3 || texto === elegido.current) { setLista([]); return }
    setCargando(true)
    const t = setTimeout(async () => {
      const r = await sugerir(texto, cerca ?? { lat: 20.9674, lng: -89.5926 })
      setLista(r); setCargando(false)
    }, 300)
    return () => clearTimeout(t)
  }, [texto, activo, cerca])

  const elegir = (s: Sugerencia) => {
    if (!activo) return
    const etiqueta = s.direccion && !s.direccion.startsWith(s.nombre) ? `${s.nombre}, ${s.direccion}` : (s.direccion || s.nombre)
    elegido.current = etiqueta
    if (activo === 'origen') onPickupChange(etiqueta); else onDestinationChange(etiqueta)
    onElegir?.(activo, { ...s, nombre: etiqueta })
    haptic('toque'); setLista([]); setActivo(null)
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  }

  const campo = (tipo: 'origen' | 'destino') => {
    const esO = tipo === 'origen'
    return (
      <div className="flex items-center gap-3 rounded-xl bg-muted px-4 py-3 transition-shadow focus-within:ring-1 focus-within:ring-primary/50">
        <div className={`h-3 w-3 rounded-full ${esO ? 'bg-primary shadow-[0_0_10px_rgba(198,244,50,0.6)]' : 'bg-secondary shadow-[0_0_10px_rgba(228,245,58,0.6)]'}`} aria-hidden="true" />
        <label htmlFor={`${tipo}-input`} className="sr-only">{esO ? 'Punto de recogida' : 'Destino'}</label>
        <input
          id={`${tipo}-input`} type="text" autoComplete="off" enterKeyHint="search"
          placeholder={esO ? '¿Dónde te recogemos?' : '¿A dónde vas?'}
          value={esO ? pickup : destination}
          onFocus={() => setActivo(tipo)}
          onBlur={() => setTimeout(() => setActivo(a => (a === tipo ? null : a)), 180)}
          onChange={(e) => { elegido.current = ''; (esO ? onPickupChange : onDestinationChange)(e.target.value) }}
          className="flex-1 bg-transparent pr-10 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
    )
  }

  return (
    <div className="relative flex flex-col gap-3">
      {campo('origen')}
      <motion.button
        onClick={onSwap}
        className="absolute right-4 top-[54px] z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-muted hover:bg-muted/80"
        whileTap={{ scale: 0.9, rotate: 180 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        aria-label="Intercambiar ubicaciones"
      >
        <ArrowUpDown className="h-5 w-5 text-muted-foreground" />
      </motion.button>
      {campo('destino')}
      <div className="absolute left-[1.625rem] top-[2.25rem] h-[calc(100%-3rem)] w-px bg-gradient-to-b from-primary to-secondary" aria-hidden="true" style={{ height: 48 }} />

      <AnimatePresence>
        {activo && (lista.length > 0 || cargando) && (
          <motion.ul initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
            className="overflow-hidden rounded-xl border border-[rgba(198,244,50,0.2)] bg-[#161B13]" role="listbox">
            {cargando && lista.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Buscando…</li>}
            {lista.map(s => (
              <li key={s.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(s)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[rgba(198,244,50,0.08)]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C6F432" strokeWidth="1.8" className="mt-0.5 flex-shrink-0"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{s.nombre}</span>
                    {s.direccion && <span className="block truncate text-xs text-muted-foreground">{s.direccion}</span>}
                  </span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
