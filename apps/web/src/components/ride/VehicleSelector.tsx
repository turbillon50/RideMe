"use client"
// Autos de estudio (negro glossy con luz lima). El elegido se enciende: aro lima, brillo y el auto se adelanta.
import { motion } from "framer-motion"
import { haptic } from "@/lib/haptics"

type VehicleType = "standard" | "comfort" | "xl"

const vehicles: { type: VehicleType; label: string; detalle: string; foto: string }[] = [
  { type: "standard", label: "Estándar", detalle: "Hasta 4", foto: "/autos/estandar.webp" },
  { type: "comfort", label: "Confort", detalle: "Más espacio", foto: "/autos/confort.webp" },
  { type: "xl", label: "XL", detalle: "Hasta 6", foto: "/autos/xl.webp" },
]

export function VehicleSelector({ selected, onSelect }: { selected: VehicleType; onSelect: (t: VehicleType) => void }) {
  return (
    <div role="radiogroup" aria-label="Tipo de auto" className="rm-autos">
      {vehicles.map((v, i) => {
        const on = selected === v.type
        return (
          <motion.button key={v.type} type="button" role="radio" aria-checked={on} data-on={on ? "1" : "0"}
            className="rm-auto" onClick={() => { if (!on) haptic("toque"); onSelect(v.type) }}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: .32, ease: [.16, 1, .3, 1] }}
            whileTap={{ scale: 0.96 }}>
            <motion.span className="rm-auto-foto" animate={on ? { x: [0, -4, 0], scale: 1.06 } : { x: 0, scale: 1 }} transition={{ duration: .45, ease: [.16, 1, .3, 1] }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.foto} alt="" draggable={false} />
            </motion.span>
            <span className="rm-auto-nombre">{v.label}</span>
            <span className="rm-auto-det">{v.detalle}</span>
          </motion.button>
        )
      })}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
    </div>
  )
}

const CSS = `
.rm-autos{display:flex;gap:8px}
.rm-auto{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:1px;padding:8px 6px 10px;border-radius:18px;cursor:pointer;
 background:#000;border:1px solid rgba(255,255,255,.1);color:#FFFFFF;
 box-shadow:inset 0 4px 10px rgba(0,0,0,.95),inset 0 -1px 0 rgba(255,255,255,.06);transition:border-color .18s,box-shadow .18s;-webkit-tap-highlight-color:transparent}
.rm-auto[data-on="1"]{border-color:#C6F432;
 box-shadow:0 0 0 1px #C6F432,0 0 26px -6px rgba(198,244,50,.6),inset 0 4px 10px rgba(0,0,0,.9),inset 0 -14px 24px -12px rgba(198,244,50,.28)}
.rm-auto-foto{display:block;width:100%;height:50px}
.rm-auto-foto img{width:100%;height:100%;object-fit:contain;mix-blend-mode:lighten;pointer-events:none;user-select:none}
.rm-auto-nombre{font-family:var(--font-display);font-weight:800;font-size:14.5px;line-height:1.15;margin-top:4px}
.rm-auto[data-on="1"] .rm-auto-nombre{color:#D6FF3A}
.rm-auto-det{font-size:11.5px;font-weight:600;color:#C4CEBC}
`
