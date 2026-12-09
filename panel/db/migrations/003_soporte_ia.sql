-- Soporte en vivo de RideMe (8-dic-2026): la IA contesta al momento y una persona puede tomar la conversación.
-- Usa la tabla "mensajes" del panel: cada conversación es un hilo.
alter table mensajes add column if not exists autor text not null default 'cliente'; -- cliente | ia | persona
alter table mensajes add column if not exists user_id uuid;

create table if not exists soporte_hilos (
  hilo         text primary key,
  user_id      uuid not null references users(id) on delete cascade,
  rol          text not null default 'pasajero',      -- pasajero | conductor
  modo         text not null default 'ia',            -- ia | persona | cerrado
  motivo       text,                                   -- por qué pasó a una persona
  creado       timestamptz not null default now(),
  actualizado  timestamptz not null default now()
);
create index if not exists soporte_hilos_user on soporte_hilos(user_id, actualizado desc);

-- Cuando una persona del negocio contesta desde el panel, la conversación queda en sus manos.
create or replace function soporte_toma_persona() returns trigger language plpgsql as $$
begin
  if new.por_persona and new.autor <> 'ia' then
    new.autor := 'persona';
    update soporte_hilos set modo = 'persona', actualizado = now() where hilo = new.hilo;
  end if;
  return new;
end $$;
drop trigger if exists soporte_toma_persona on mensajes;
create trigger soporte_toma_persona before insert on mensajes for each row execute function soporte_toma_persona();
