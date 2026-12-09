"use client"

import { motion, AnimatePresence } from "framer-motion"
import { Minus, Plus } from '@/components/icons'

interface PriceSelectorProps {
  price: number
  onPriceChange: (price: number) => void
}

export function PriceSelector({ price, onPriceChange }: PriceSelectorProps) {
  const increment = () => onPriceChange(Math.min(price + 5, 500))
  const decrement = () => onPriceChange(Math.max(price - 5, 20))

  return (
    <div className="flex items-center justify-between rounded-2xl px-4 py-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--border-hover)' }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>Precio<br />sugerido</span>
      
      <div className="flex items-center gap-4">
        <motion.button
          onClick={decrement}
          type="button" className="rm-orb" style={{ width: 46, height: 46 }}
          whileTap={{ scale: 0.9 }}
          aria-label="Bajar $5"
        >
          <Minus className="h-5 w-5" />
        </motion.button>

        <div className="min-w-[100px] text-center">
          <AnimatePresence mode="popLayout">
            <motion.span
              key={price}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -10, opacity: 0 }}
              transition={{ duration: 0.15 }}
              style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 46, letterSpacing: '-0.04em', color: 'var(--text-primary)', display: 'inline-block' }}
            >
              ${price}
            </motion.span>
          </AnimatePresence>
        </div>

        <motion.button
          onClick={increment}
          type="button" className="rm-orb rm-orb--lima" style={{ width: 46, height: 46 }}
          whileTap={{ scale: 0.9 }}
          aria-label="Subir $5"
        >
          <Plus className="h-5 w-5" />
        </motion.button>
      </div>
    </div>
  )
}
