-- Entrada con Face ID / huella propia de RideMe (Luis 9-dic-2026). Solo agrega tablas nuevas.
-- llaves: passkeys del teléfono. clerk_id vacío = "en espera" (se tomó la cara antes de tener cuenta);
-- se amarra a la cuenta al entrar con Google o con datos, y si no se amarra antes de pendiente_hasta, no sirve.
CREATE TABLE IF NOT EXISTS llaves (
  credencial      text PRIMARY KEY,
  clerk_id        text,
  llave_publica   text NOT NULL,
  contador        bigint NOT NULL DEFAULT 0,
  transportes     text,
  pendiente_hasta timestamptz,
  creada          timestamptz NOT NULL DEFAULT now(),
  usada           timestamptz
);
CREATE INDEX IF NOT EXISTS llaves_clerk ON llaves (clerk_id);
CREATE TABLE IF NOT EXISTS llaves_retos (
  id      text PRIMARY KEY,
  reto    text NOT NULL,
  expira  timestamptz NOT NULL
);
