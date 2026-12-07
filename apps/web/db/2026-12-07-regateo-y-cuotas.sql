-- RideMe · 7-dic-2026 (Vulcano): regateo real y estado de cuenta del conductor.
CREATE TABLE IF NOT EXISTS ride_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id uuid NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  price numeric(10,2) NOT NULL,
  status text NOT NULL DEFAULT 'pendiente',          -- pendiente | aceptada | rechazada | vencida | descartada
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ride_id, driver_id)
);
CREATE INDEX IF NOT EXISTS ride_offers_ride ON ride_offers(ride_id, status);

CREATE TABLE IF NOT EXISTS ride_skips (            -- el conductor pasó de un viaje: no se le vuelve a mostrar
  ride_id uuid NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ride_id, driver_id)
);

CREATE TABLE IF NOT EXISTS driver_cargos (         -- cuotas: $200 por semana y $10 por servicio captado por la app
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  tipo text NOT NULL,                              -- semana | servicio
  concepto text NOT NULL,
  monto numeric(10,2) NOT NULL,
  ride_id uuid REFERENCES rides(id) ON DELETE SET NULL,
  semana date,                                     -- lunes de la semana cobrada
  estado text NOT NULL DEFAULT 'pendiente',        -- pendiente | pagado | condonado
  pagado_at timestamptz,
  referencia text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS driver_cargos_semana ON driver_cargos(driver_id, semana) WHERE tipo='semana';
CREATE UNIQUE INDEX IF NOT EXISTS driver_cargos_servicio ON driver_cargos(ride_id) WHERE tipo='servicio';
