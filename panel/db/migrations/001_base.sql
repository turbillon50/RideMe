-- Panel Maestro — migracion base. ADITIVA: solo CREATE IF NOT EXISTS.
-- Nivel 1 a Nivel 7 de la LEY DEL PANEL §9.

create extension if not exists "pgcrypto";

-- ───────────────────────── ajustes generales (marca, banderas) ─────────────────
create table if not exists ajustes (
  clave        text primary key,
  valor        jsonb not null default '{}'::jsonb,
  actualizado  timestamptz not null default now()
);

-- ───────────────────────── NIVEL 1 · acceso, personas, roles ───────────────────
create table if not exists personas (
  id                      uuid primary key default gen_random_uuid(),
  nombre                  text not null,
  correo                  text unique,
  telefono                text,
  es_dueno                boolean not null default false,
  clave_hash              text,
  estado                  text not null default 'activa',   -- activa | suspendida
  sesiones_validas_desde  timestamptz not null default now(),
  creado                  timestamptz not null default now(),
  borrado                 boolean not null default false
);

create table if not exists roles (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique,
  descripcion text,
  -- [{modulo, acciones:[ver,crear,editar,borrar,publicar,subir,descargar,exportar],
  --   alcance:{tipo:'todo'|'sucursal'|'propio', valores:[]}, limites:{monto_max}}]
  permisos    jsonb not null default '[]'::jsonb,
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);

create table if not exists persona_roles (
  persona_id uuid not null references personas(id) on delete cascade,
  rol_id     uuid not null references roles(id) on delete cascade,
  primary key (persona_id, rol_id)
);

create table if not exists sesiones (
  id          uuid primary key default gen_random_uuid(),
  persona_id  uuid not null references personas(id) on delete cascade,
  token_hash  text not null unique,
  dispositivo text,
  creada      timestamptz not null default now(),
  expira      timestamptz not null
);
create index if not exists sesiones_persona_idx on sesiones(persona_id);

-- bitacora (lenguaje de dueño: "Bitacora", nunca "audit log")
create table if not exists bitacora (
  id         bigserial primary key,
  cuando     timestamptz not null default now(),
  quien      text,
  persona_id uuid,
  modulo     text,
  accion     text,
  objeto     text,
  objeto_id  text,
  detalle    jsonb not null default '{}'::jsonb
);
create index if not exists bitacora_cuando_idx on bitacora(cuando desc);
create index if not exists bitacora_modulo_idx on bitacora(modulo);

-- papelera: todo borrado pasa por aqui y se puede restaurar
create table if not exists papelera (
  id           uuid primary key default gen_random_uuid(),
  tabla        text not null,
  registro_id  text not null,
  etiqueta     text,
  datos        jsonb not null,
  borrado_por  text,
  cuando       timestamptz not null default now(),
  restaurado   boolean not null default false,
  restaurado_en timestamptz
);
create index if not exists papelera_cuando_idx on papelera(cuando desc);

-- archivos y fotos (Vercel Blob)
create table if not exists archivos (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  url        text not null,
  tipo       text,
  bytes      bigint default 0,
  carpeta    text not null default 'general',
  subido_por text,
  creado     timestamptz not null default now(),
  borrado    boolean not null default false
);

-- ───────────────────────── NIVEL 1 · Canvas (pantallas de la app) ──────────────
create table if not exists pantallas (
  id              text primary key,
  nombre          text not null,
  ruta            text,
  modulo_control  text,
  visible         boolean not null default true,
  orden           int not null default 0
);

create table if not exists bloques (
  id          uuid primary key default gen_random_uuid(),
  pantalla_id text not null references pantallas(id) on delete cascade,
  tipo        text not null,              -- texto | imagen | boton | carrusel | video | seccion
  orden       int not null default 0,
  visible     boolean not null default true,
  contenido   jsonb not null default '{}'::jsonb,
  original    jsonb,                      -- para "Restaurar lo original"
  creado      timestamptz not null default now()
);
create index if not exists bloques_pantalla_idx on bloques(pantalla_id, orden);

-- ───────────────────────── NIVEL 2 · MCP e integraciones ───────────────────────
create table if not exists mcp_tokens (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null default 'Token del dueño',
  token_hash text not null,
  prefijo    text,
  persona_id uuid references personas(id) on delete set null,
  activo     boolean not null default true,
  creado     timestamptz not null default now(),
  ultimo_uso timestamptz
);

create table if not exists integraciones (
  id                   uuid primary key default gen_random_uuid(),
  app                  text not null unique,   -- googledrive | gmail | googlecalendar | notion
  nombre               text not null,
  estado               text not null default 'desconectada',
  connected_account_id text,
  usuario_composio     text,
  ultimo_error         text,
  actualizado          timestamptz not null default now()
);

-- ───────────────────────── NIVEL 3 · avisos push ───────────────────────────────
create table if not exists push_suscripciones (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text not null unique,
  p256dh      text,
  auth        text,
  usuario_ref text,
  grupo       text default 'todos',
  activa      boolean not null default true,
  navegador   text,
  creado      timestamptz not null default now()
);

create table if not exists avisos (
  id               uuid primary key default gen_random_uuid(),
  titulo           text not null,
  cuerpo           text,
  imagen           text,
  liga             text,
  destino          jsonb not null default '{"tipo":"todos"}'::jsonb,
  programado_para  timestamptz,
  enviado_en       timestamptz,
  estado           text not null default 'borrador',  -- borrador|programado|enviado|fallo
  entregados       int not null default 0,
  abiertos         int not null default 0,
  fallidos         int not null default 0,
  creado_por       text,
  creado           timestamptz not null default now(),
  borrado          boolean not null default false
);

create table if not exists aviso_plantillas (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null,
  titulo  text not null,
  cuerpo  text,
  imagen  text,
  liga    text,
  borrado boolean not null default false
);

create table if not exists aviso_entregas (
  id              bigserial primary key,
  aviso_id        uuid references avisos(id) on delete cascade,
  suscripcion_id  uuid,
  estado          text not null default 'entregado',  -- entregado | fallo | abierto
  detalle         text,
  cuando          timestamptz not null default now()
);

-- ───────────────────────── NIVEL 4 · mapas, camaras, dispositivos ──────────────
create table if not exists ubicaciones (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null,
  tipo      text not null default 'negocio',   -- negocio | cliente | punto
  lat       double precision not null,
  lng       double precision not null,
  direccion text,
  creado    timestamptz not null default now(),
  borrado   boolean not null default false
);

create table if not exists zonas (
  id       uuid primary key default gen_random_uuid(),
  nombre   text not null,
  poligono jsonb not null,            -- [[lat,lng], ...]
  regla    text,
  precio   numeric(12,2) default 0,
  color    text default '#2BD9A8',
  creado   timestamptz not null default now(),
  borrado  boolean not null default false
);

create table if not exists rutas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  puntos      jsonb not null default '[]'::jsonb,
  responsable text,
  estado      text not null default 'planeada',
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);

create table if not exists posiciones (
  id     bigserial primary key,
  movil  text not null,
  lat    double precision not null,
  lng    double precision not null,
  cuando timestamptz not null default now()
);
create index if not exists posiciones_movil_idx on posiciones(movil, cuando desc);

create table if not exists geocercas (
  id       uuid primary key default gen_random_uuid(),
  nombre   text not null,
  zona_id  uuid references zonas(id) on delete cascade,
  aviso_al text not null default 'entrar',    -- entrar | salir | ambos
  activa   boolean not null default true,
  borrado  boolean not null default false
);

create table if not exists dispositivos (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  tipo          text not null,   -- impresora | lector | bascula | terminal | sensor | camara
  ubicacion     text,
  responsable   text,
  token_hash    text,
  prefijo       text,
  estado        text not null default 'sin señal',
  ultimo_latido timestamptz,
  enlace_hls    text,
  creado        timestamptz not null default now(),
  borrado       boolean not null default false
);

-- ───────────────────────── NIVEL 5 · operacion diaria ──────────────────────────
create table if not exists pendientes (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null,
  detalle     text,
  modulo      text,
  ruta        text,
  prioridad   int not null default 2,          -- 1 alta, 2 media, 3 baja
  estado      text not null default 'abierto', -- abierto | resuelto
  vence       date,
  creado      timestamptz not null default now(),
  resuelto_en timestamptz,
  borrado     boolean not null default false
);

create table if not exists sucursales (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null,
  direccion text,
  telefono  text,
  lat       double precision,
  lng       double precision,
  activa    boolean not null default true,
  creado    timestamptz not null default now(),
  borrado   boolean not null default false
);

create table if not exists catalogo (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  descripcion text,
  precio      numeric(12,2) not null default 0,
  moneda      text not null default 'MXN',
  categoria   text,
  sku         text,
  foto        text,
  existencia  int not null default 0,
  minimo      int not null default 0,
  activo      boolean not null default true,
  orden       int not null default 0,
  sucursal_id uuid references sucursales(id) on delete set null,
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);

create table if not exists clientes (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  telefono    text,
  correo      text,
  notas       text,
  estado      text not null default 'activo',   -- activo | suspendido
  sucursal_id uuid references sucursales(id) on delete set null,
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);

-- ───────────────────────── NIVEL 6 · modulos por giro ──────────────────────────
create table if not exists pedidos (
  id             uuid primary key default gen_random_uuid(),
  folio          text unique,
  cliente_id     uuid references clientes(id) on delete set null,
  cliente_nombre text,
  items          jsonb not null default '[]'::jsonb,
  total          numeric(12,2) not null default 0,
  estado         text not null default 'nuevo',  -- nuevo|preparando|listo|entregado|cancelado
  sucursal_id    uuid references sucursales(id) on delete set null,
  creado         timestamptz not null default now(),
  borrado        boolean not null default false
);

create table if not exists citas (
  id             uuid primary key default gen_random_uuid(),
  cliente_nombre text not null,
  servicio       text,
  cuando         timestamptz not null,
  duracion_min   int not null default 60,
  estado         text not null default 'agendada', -- agendada|atendida|cancelada
  responsable    text,
  sucursal_id    uuid references sucursales(id) on delete set null,
  creado         timestamptz not null default now(),
  borrado        boolean not null default false
);

create table if not exists caja_movimientos (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null default 'ingreso',   -- ingreso | egreso
  concepto    text not null,
  monto       numeric(12,2) not null default 0,
  metodo      text not null default 'efectivo',
  sucursal_id uuid references sucursales(id) on delete set null,
  quien       text,
  cuando      timestamptz not null default now(),
  borrado     boolean not null default false
);

create table if not exists cortes (
  id          uuid primary key default gen_random_uuid(),
  sucursal_id uuid references sucursales(id) on delete set null,
  abierto     timestamptz not null default now(),
  cerrado     timestamptz,
  inicial     numeric(12,2) default 0,
  esperado    numeric(12,2) default 0,
  contado     numeric(12,2) default 0,
  diferencia  numeric(12,2) default 0,
  quien       text,
  borrado     boolean not null default false
);

create table if not exists promociones (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  tipo        text not null default 'descuento',  -- descuento | 2x1 | envio
  valor       numeric(12,2) default 0,
  desde       date,
  hasta       date,
  activa      boolean not null default true,
  condiciones jsonb not null default '{}'::jsonb,
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);

create table if not exists recompensas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  puntos      int not null default 0,
  descripcion text,
  activa      boolean not null default true,
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);

create table if not exists mensajes (
  id             uuid primary key default gen_random_uuid(),
  hilo           text not null,
  cliente_nombre text,
  texto          text not null,
  por_persona    boolean not null default false,   -- true = lo contesto una persona del negocio
  leido          boolean not null default false,
  cuando         timestamptz not null default now(),
  borrado        boolean not null default false
);
create index if not exists mensajes_hilo_idx on mensajes(hilo, cuando);

create table if not exists movimientos_inventario (
  id          bigserial primary key,
  catalogo_id uuid references catalogo(id) on delete cascade,
  tipo        text not null default 'entrada',    -- entrada | salida | ajuste
  cantidad    int not null default 0,
  motivo      text,
  quien       text,
  cuando      timestamptz not null default now()
);

-- modulos apagados pero listos (N6): contratos, comisiones, rutas de reparto
create table if not exists contratos (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null,
  cliente_nombre text,
  machote        text,
  estado         text not null default 'borrador',
  archivo_url    text,
  creado         timestamptz not null default now(),
  borrado        boolean not null default false
);

create table if not exists comisiones (
  id          uuid primary key default gen_random_uuid(),
  persona     text not null,
  concepto    text,
  monto       numeric(12,2) not null default 0,
  estado      text not null default 'pendiente',
  periodo     text,
  creado      timestamptz not null default now(),
  borrado     boolean not null default false
);
