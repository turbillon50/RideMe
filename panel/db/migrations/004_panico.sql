-- Botón de pánico (Luis 8-dic-2026): cada alerta queda registrada, con su ubicación, y se ve en el panel al momento.
create table if not exists alertas_panico (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  rol text not null default 'pasajero' check (rol in ('pasajero','conductor')),
  ride_id uuid,
  lat double precision,
  lng double precision,
  estado text not null default 'activa' check (estado in ('activa','atendida','falsa')),
  hilo text,
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now()
);
create index if not exists alertas_panico_activas on alertas_panico (estado, creada desc);
