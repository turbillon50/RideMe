-- RideMe sobre el Panel Maestro (Vulcano, 8-dic-2026). Aditiva: no borra nada de la app.
-- Las tablas de la app (users, drivers, rides, vehicles, driver_cargos...) se reusan por medio de
-- vistas con el formato del CRUD del panel (id, creado, borrado + campos) y disparadores que
-- escriben de vuelta en las tablas de la app.

alter table drivers add column if not exists borrado boolean not null default false;
alter table users   add column if not exists borrado boolean not null default false;

-- El chofer entra al panel como persona ligada a su conductor.
alter table personas add column if not exists driver_id uuid unique references drivers(id) on delete set null;

-- ───────────────────────── El negocio del chofer ─────────────────────────
create table if not exists chofer_gastos (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz not null default now(),
  borrado boolean not null default false,
  conductor_id uuid not null references drivers(id) on delete cascade,
  fecha date not null default current_date,
  categoria text not null default 'gasolina',   -- gasolina | lavado | comida | casetas | estacionamiento | celular | multas | otro
  concepto text not null,
  monto numeric(10,2) not null default 0,
  notas text, foto text
);
create index if not exists chofer_gastos_conductor on chofer_gastos(conductor_id, fecha desc);

create table if not exists chofer_autos (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz not null default now(),
  borrado boolean not null default false,
  conductor_id uuid not null references drivers(id) on delete cascade,
  vehiculo text not null,                       -- "Nissan Versa 2022"
  tenencia text not null default 'propio',      -- propio | credito | renta
  pago_monto numeric(10,2),                     -- lo que paga de renta o crédito
  pago_frecuencia text default 'semanal',       -- semanal | quincenal | mensual
  proximo_pago date,
  pagos_restantes integer,
  aseguradora text, seguro_costo numeric(10,2), seguro_vence date,
  verificacion_vence date, tenencia_vence date,
  km_actual integer, rendimiento_km_l numeric(5,2) default 14, precio_gasolina numeric(6,2) default 24.5,
  notas text, foto text
);
create index if not exists chofer_autos_conductor on chofer_autos(conductor_id);

create table if not exists chofer_mantenimientos (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz not null default now(),
  borrado boolean not null default false,
  conductor_id uuid not null references drivers(id) on delete cascade,
  fecha date not null default current_date,
  servicio text not null,                        -- afinación, aceite, llantas, frenos…
  km integer, costo numeric(10,2) default 0, taller text,
  proximo_km integer, proxima_fecha date,
  notas text, foto text
);
create index if not exists chofer_mant_conductor on chofer_mantenimientos(conductor_id, fecha desc);

-- ───────────────────────── Vistas de la operación ─────────────────────────
create or replace view conductores as
select d.id, d.created_at as creado, d.borrado,
       coalesce(nullif(u.name,''), trim(concat(u.first_name,' ',u.last_name)), u.email) as nombre,
       u.phone as telefono, u.email as correo,
       case when d.borrado then 'suspendido'
            when u.is_blocked then 'suspendido'
            when d.approval_status = 'approved' then 'aprobado'
            when d.approval_status = 'rejected' then 'rechazado'
            else 'por revisar' end as estado,
       d.is_online as en_linea, d.approval_notes as notas,
       d.license_number as licencia, d.license_expiry_date as licencia_vence,
       d.rating_average as calificacion, d.total_trips as viajes, d.total_earnings as ganado,
       v.make || ' ' || v.model || coalesce(' ' || v.year, '') as vehiculo, v.color, v.plate_number as placas,
       (select coalesce(sum(c.monto),0) from driver_cargos c where c.driver_id = d.id and c.estado = 'pendiente') as debe,
       a.seguro_vence, a.tenencia as tenencia_auto,
       (select count(*) from driver_documents dd where dd.driver_id = d.id) as documentos,
       d.current_location_updated_at as visto
  from drivers d
  join users u on u.id = d.user_id
  left join lateral (select * from vehicles v where v.driver_id = d.id and v.is_active order by v.created_at desc limit 1) v on true
  left join lateral (select * from chofer_autos a where a.conductor_id = d.id and not a.borrado order by a.creado desc limit 1) a on true
 where u.deleted_at is null;

create or replace function conductores_cambia() returns trigger language plpgsql as $$
begin
  if new.estado is distinct from old.estado then
    if new.estado = 'aprobado' then
      update drivers set approval_status = 'approved', is_approved = true, borrado = false, updated_at = now() where id = old.id;
      update users set is_blocked = false where id = (select user_id from drivers where id = old.id);
    elsif new.estado = 'rechazado' then
      update drivers set approval_status = 'rejected', is_approved = false, is_online = false, updated_at = now() where id = old.id;
    elsif new.estado = 'suspendido' then
      update drivers set is_approved = false, is_online = false, updated_at = now() where id = old.id;
      update users set is_blocked = true where id = (select user_id from drivers where id = old.id);
    elsif new.estado = 'por revisar' then
      update drivers set approval_status = 'pending', is_approved = false, updated_at = now() where id = old.id;
    else
      raise exception 'Los estados posibles son: por revisar, aprobado, rechazado y suspendido.';
    end if;
  end if;
  if new.borrado is distinct from old.borrado then
    update drivers set borrado = new.borrado, is_online = case when new.borrado then false else is_online end where id = old.id;
  end if;
  update drivers set approval_notes = new.notas, license_number = new.licencia, license_expiry_date = new.licencia_vence,
                     updated_at = now() where id = old.id;
  update users set name = coalesce(new.nombre, name), phone = new.telefono, updated_at = now()
   where id = (select user_id from drivers where id = old.id);
  return new;
end $$;
drop trigger if exists conductores_cambia on conductores;
create trigger conductores_cambia instead of update on conductores for each row execute function conductores_cambia();

create or replace function rideme_no_alta() returns trigger language plpgsql as $$
begin
  raise exception 'Esto se da de alta desde la app: el conductor entra en "Quiero manejar" y el pasajero al pedir su primer viaje.';
end $$;
drop trigger if exists conductores_alta on conductores;
create trigger conductores_alta instead of insert on conductores for each row execute function rideme_no_alta();

create or replace view viajes as
select r.id, r.created_at as creado, false as borrado,
       r.origin_address as origen, r.destination_address as destino,
       case r.status::text when 'searching' then 'buscando' when 'negotiating' then 'negociando'
            when 'accepted' then 'aceptado' when 'driver_en_route' then 'en camino'
            when 'arrived' then 'llegó' when 'in_progress' then 'en viaje'
            when 'completed' then 'terminado' when 'cancelled' then 'cancelado' else r.status::text end as estado,
       r.proposed_price as propuesto, coalesce(r.final_price, r.proposed_price) as precio,
       r.commission_amount as cuota_servicio, r.estimated_km as km, r.estimated_minutes as minutos,
       r.ride_type as tipo, r.vehicle_type::text as vehiculo, r.payment_method::text as pago,
       r.rating_by_passenger as calificacion,
       r.driver_id as conductor_id,
       coalesce(nullif(du.name,''), du.email) as conductor,
       coalesce(nullif(pu.name,''), pu.email) as pasajero,
       r.passenger_id as pasajero_id,
       r.cancel_reason as motivo_cancelacion, r.cancelled_by as cancelo,
       r.completed_at as termino, r.origin_latitude as lat, r.origin_longitude as lng
  from rides r
  left join users pu on pu.id = r.passenger_id
  left join drivers d on d.id = r.driver_id
  left join users du on du.id = d.user_id;

create or replace function viajes_cambia() returns trigger language plpgsql as $$
begin
  if new.estado is distinct from old.estado then
    if new.estado = 'cancelado' then
      update rides set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin',
             cancel_reason = coalesce(new.motivo_cancelacion, 'Cancelado desde el panel'), updated_at = now()
       where id = old.id and status not in ('completed','cancelled');
    else
      raise exception 'Desde el panel solo se puede cancelar un viaje; lo demás lo mueven el pasajero y el conductor.';
    end if;
  elsif new.motivo_cancelacion is distinct from old.motivo_cancelacion then
    update rides set cancel_reason = new.motivo_cancelacion, updated_at = now() where id = old.id;
  end if;
  return new;
end $$;
drop trigger if exists viajes_cambia on viajes;
create trigger viajes_cambia instead of update on viajes for each row execute function viajes_cambia();
drop trigger if exists viajes_alta on viajes;
create trigger viajes_alta instead of insert on viajes for each row execute function rideme_no_alta();

create or replace view pasajeros as
select u.id, u.created_at as creado, u.borrado,
       coalesce(nullif(u.name,''), trim(concat(u.first_name,' ',u.last_name)), u.email) as nombre,
       u.phone as telefono, u.email as correo,
       case when u.is_blocked then 'suspendido' else 'activo' end as estado,
       (select count(*) from rides r where r.passenger_id = u.id) as viajes,
       (select count(*) from rides r where r.passenger_id = u.id and r.status = 'cancelled' and r.cancelled_by = 'passenger') as cancelados,
       (select max(r.created_at) from rides r where r.passenger_id = u.id) as ultimo_viaje,
       u.preferred_payment as pago
  from users u
 where u.role = 'passenger' and u.deleted_at is null;

create or replace function pasajeros_cambia() returns trigger language plpgsql as $$
begin
  if new.estado not in ('activo','suspendido') then raise exception 'El estado es activo o suspendido.'; end if;
  update users set name = coalesce(new.nombre, name), phone = new.telefono,
         is_blocked = (new.estado = 'suspendido'), borrado = new.borrado, updated_at = now()
   where id = old.id;
  return new;
end $$;
drop trigger if exists pasajeros_cambia on pasajeros;
create trigger pasajeros_cambia instead of update on pasajeros for each row execute function pasajeros_cambia();
drop trigger if exists pasajeros_alta on pasajeros;
create trigger pasajeros_alta instead of insert on pasajeros for each row execute function rideme_no_alta();

create or replace view cuotas as
select c.id, c.created_at as creado, false as borrado,
       c.concepto, c.tipo, c.monto, c.estado, c.referencia, c.semana, c.pagado_at as pagado,
       c.driver_id as conductor_id, c.ride_id as viaje_id,
       coalesce(nullif(u.name,''), u.email) as conductor
  from driver_cargos c
  join drivers d on d.id = c.driver_id
  join users u on u.id = d.user_id;

create or replace function cuotas_cambia() returns trigger language plpgsql as $$
begin
  if new.estado not in ('pendiente','pagado','condonado') then
    raise exception 'El estado de una cuota es pendiente, pagado o condonado.';
  end if;
  update driver_cargos set estado = new.estado, referencia = new.referencia,
         pagado_at = case when new.estado = 'pagado' and old.estado <> 'pagado' then now()
                          when new.estado = 'pendiente' then null else pagado_at end
   where id = old.id;
  return new;
end $$;
drop trigger if exists cuotas_cambia on cuotas;
create trigger cuotas_cambia instead of update on cuotas for each row execute function cuotas_cambia();
drop trigger if exists cuotas_alta on cuotas;
create trigger cuotas_alta instead of insert on cuotas for each row execute function rideme_no_alta();

-- ───────────────────────── Dónde andan ─────────────────────────
-- Cada vez que la app del conductor reporta su ubicación, queda en "posiciones" del panel.
create or replace function rideme_posicion() returns trigger language plpgsql as $$
declare etiqueta text;
begin
  if new.current_latitude is null or new.current_longitude is null then return new; end if;
  if tg_op = 'UPDATE' and new.current_latitude is not distinct from old.current_latitude
     and new.current_longitude is not distinct from old.current_longitude then return new; end if;
  select coalesce(nullif(u.name,''), u.email) || coalesce(' · ' || v.plate_number, '') into etiqueta
    from users u left join vehicles v on v.driver_id = new.id and v.is_active
   where u.id = new.user_id limit 1;
  insert into posiciones (movil, lat, lng) values (coalesce(etiqueta, new.id::text), new.current_latitude, new.current_longitude);
  return new;
end $$;
drop trigger if exists rideme_posicion on drivers;
create trigger rideme_posicion after insert or update of current_latitude, current_longitude on drivers
  for each row execute function rideme_posicion();

-- Rol de fábrica para el panel del chofer: solo lo suyo.
insert into roles (nombre, descripcion, permisos)
select 'Conductor', 'Cada chofer: su negocio, sus viajes y su cuenta con RideMe. Solo ve lo suyo.',
  '[{"modulo":"mi_negocio","acciones":["ver"],"alcance":{"tipo":"propio"}},
    {"modulo":"calculadora","acciones":["ver"],"alcance":{"tipo":"propio"}},
    {"modulo":"gastos","acciones":["ver","crear","editar","borrar","subir","exportar"],"alcance":{"tipo":"propio"}},
    {"modulo":"mi_auto","acciones":["ver","crear","editar","borrar","subir"],"alcance":{"tipo":"propio"}},
    {"modulo":"mantenimiento","acciones":["ver","crear","editar","borrar","subir"],"alcance":{"tipo":"propio"}},
    {"modulo":"viajes","acciones":["ver","exportar"],"alcance":{"tipo":"propio"}},
    {"modulo":"cuotas","acciones":["ver"],"alcance":{"tipo":"propio"}},
    {"modulo":"perfil","acciones":["ver","editar"],"alcance":{"tipo":"propio"}},
    {"modulo":"ayuda","acciones":["ver"],"alcance":{"tipo":"propio"}},
    {"modulo":"inicio","acciones":["ver"],"alcance":{"tipo":"propio"}}]'::jsonb
where not exists (select 1 from roles where nombre = 'Conductor');
