"use client"

import { motion } from "framer-motion"
import { Banknote, CreditCard } from '@/components/icons'

type PaymentMethod = "cash" | "card"

interface PaymentSelectorProps {
  selected: PaymentMethod
  onSelect: (method: PaymentMethod) => void
}

export function PaymentSelector({ selected, onSelect }: PaymentSelectorProps) {
  return (
    <div className="flex gap-2">
      <PaymentOption
        label="Efectivo"
        icon={<Banknote className="h-5 w-5" />}
        isSelected={selected === "cash"}
        onClick={() => onSelect("cash")}
      />
      <PaymentOption
        label="Tarjeta"
        icon={<CreditCard className="h-5 w-5" />}
        isSelected={selected === "card"}
        onClick={() => onSelect("card")}
      />
    </div>
  )
}

interface PaymentOptionProps {
  label: string
  icon: React.ReactNode
  isSelected: boolean
  onClick: () => void
}

function PaymentOption({ label, icon, isSelected, onClick }: PaymentOptionProps) {
  return (
    <motion.button
      onClick={onClick}
      type="button" className="rm-seg" data-on={isSelected ? '1' : '0'} aria-pressed={isSelected}
      whileTap={{ scale: 0.98 }}
    >
      {icon}
      <span>{label}</span>
    </motion.button>
  )
}
