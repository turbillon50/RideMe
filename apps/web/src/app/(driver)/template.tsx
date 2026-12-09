'use client';
import { motion } from 'framer-motion';

// Cada pantalla del conductor entra suave (sube y aparece), nada de saltos secos.
export default function Plantilla({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .28, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}
