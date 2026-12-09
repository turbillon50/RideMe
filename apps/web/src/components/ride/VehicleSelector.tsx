"use client"

import { motion } from "framer-motion"
import { haptic } from "@/lib/haptics"

type VehicleType = "standard" | "comfort" | "xl"

interface VehicleSelectorProps {
  selected: VehicleType
  onSelect: (type: VehicleType) => void
}

// Autos de perfil dibujados a mano (línea delgada): el pasajero ve de un vistazo qué tamaño pide.
const AUTO: Record<VehicleType, JSX.Element> = {
  standard: <><path d="M6 27h-2.5a1.5 1.5 0 0 1-1.5-1.5V22c0-1.4.9-2.6 2.2-3l6.3-1.9 5.4-5.3a4 4 0 0 1 2.8-1.2h12.8a4 4 0 0 1 3.2 1.6l4.3 5.6 4.2.9A3 3 0 0 1 46 21.6v3.9a1.5 1.5 0 0 1-1.5 1.5H42" /><path d="M17 27h14" /><circle cx="11.5" cy="27" r="4" /><circle cx="36.5" cy="27" r="4" /><path d="M14 17.5h24M24.5 11.6v5.9" /></>,
  comfort: <><path d="M6 27H3.5A1.5 1.5 0 0 1 2 25.5v-4c0-1.5 1-2.8 2.4-3.1l6.8-1.7 6-5.4a4 4 0 0 1 2.7-1h11.6a4 4 0 0 1 3 1.4l5 5.5 4.6 1.1a3 3 0 0 1 2.3 2.9v4.3a1.5 1.5 0 0 1-1.5 1.5H42" /><path d="M17 27h14" /><circle cx="11.5" cy="27" r="4" /><circle cx="36.5" cy="27" r="4" /><path d="M13 16.6h27M25 10.4v6.2" /><path d="M43 20.5h3" /></>,
  xl: <><path d="M6 28H3.5A1.5 1.5 0 0 1 2 26.5V15a4 4 0 0 1 4-4h25.5a4 4 0 0 1 3 1.4l6 6.6 3.8 1A3 3 0 0 1 46.5 23v3.5a1.5 1.5 0 0 1-1.5 1.5H42" /><path d="M17 28h14" /><circle cx="11.5" cy="28" r="4" /><circle cx="36.5" cy="28" r="4" /><path d="M2 18.5h37.5M14 11v7.5M26 11v7.5" /></>,
}

const vehicles: { type: VehicleType; label: string; detalle: string }[] = [
  { type: "standard", label: "Estándar", detalle: "Hasta 4" },
  { type: "comfort", label: "Confort", detalle: "Más espacio" },
  { type: "xl", label: "XL", detalle: "Hasta 6" },
]

export function VehicleSelector({ selected, onSelect }: VehicleSelectorProps) {
  return (
    <div role="radiogroup" aria-label="Tipo de auto" style={{ display: 'flex', gap: 8 }}>
      {vehicles.map((v) => {
        const on = selected === v.type
        return (
          <motion.button key={v.type} type="button" role="radio" aria-checked={on}
            onClick={() => { if (!on) haptic('toque'); onSelect(v.type) }}
            className="rm-seg" data-on={on ? '1' : '0'}
            style={{ flexDirection: 'column', gap: 2, minHeight: 92, padding: '10px 6px' }}
            whileTap={{ scale: 0.96 }}>
            <motion.svg viewBox="0 0 48 34" width="58" height="40" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
              animate={on ? { x: [0, 3, 0] } : { x: 0 }} transition={{ duration: .45, ease: 'easeOut' }} aria-hidden>
              {AUTO[v.type]}
            </motion.svg>
            <span style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.1 }}>{v.label}</span>
            <span style={{ fontSize: 11.5, fontWeight: 600, opacity: .75 }}>{v.detalle}</span>
          </motion.button>
        )
      })}
    </div>
  )
}
