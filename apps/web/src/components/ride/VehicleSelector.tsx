"use client"

import { motion } from "framer-motion"
import { Car } from '@/components/icons'

type VehicleType = "standard" | "comfort" | "xl"

interface VehicleSelectorProps {
  selected: VehicleType
  onSelect: (type: VehicleType) => void
}

const vehicles: { type: VehicleType; label: string }[] = [
  { type: "standard", label: "Estándar" },
  { type: "comfort", label: "Confort" },
  { type: "xl", label: "XL" },
]

export function VehicleSelector({ selected, onSelect }: VehicleSelectorProps) {
  return (
    <div className="flex gap-2">
      {vehicles.map((vehicle) => {
        const isSelected = selected === vehicle.type
        return (
          <motion.button
            key={vehicle.type}
            onClick={() => onSelect(vehicle.type)}
            type="button" className="rm-seg" data-on={isSelected ? '1' : '0'} aria-pressed={isSelected}
            whileTap={{ scale: 0.98 }}
          >
            <Car className="h-4 w-4" />
            <span>{vehicle.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
}
