-- RideMe · 8-dic-2026 (Vulcano): marco legal, notificaciones push, compartir viaje, baja de cuenta.
CREATE TABLE IF NOT EXISTS legal_aceptaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  documento text NOT NULL,          -- terminos | privacidad | conductor
  version text NOT NULL,
  ip text, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, documento, version)
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL, auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions(user_id);
ALTER TABLE rides ADD COLUMN IF NOT EXISTS share_token text UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS contacto_confianza_nombre text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS contacto_confianza_telefono text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completado_at timestamptz;
