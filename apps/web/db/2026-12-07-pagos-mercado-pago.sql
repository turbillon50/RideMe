-- RideMe · 7-dic-2026 (Vulcano): pagos de cuotas del conductor con Mercado Pago (Checkout Pro).
CREATE TABLE IF NOT EXISTS driver_pagos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  monto numeric(10,2) NOT NULL,
  cargo_ids uuid[] NOT NULL,
  preference_id text,
  mp_payment_id text,
  estado text NOT NULL DEFAULT 'creado',   -- creado | aprobado | rechazado
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS driver_pagos_driver ON driver_pagos(driver_id, created_at DESC);
