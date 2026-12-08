# TRASPLANTE — cómo montar este panel en una app que ya existe

Este repo es **la base**. Trasplantarlo a una app de cliente es **cambiar dos
archivos de configuración y correr dos comandos**. No se reescriben pantallas.

Objetivo medido: **menos de un día de trabajo**, con la app ya conectada,
su MCP respondiendo y la clave en manos de Luis.

> Antes de empezar, lee la [LEY DEL PANEL](https://github.com/turbillon50/metodo-flutter/blob/main/LEY-DEL-PANEL.md)
> y la [LEY DE LA CASA](https://github.com/turbillon50/metodo-flutter/blob/main/LEY-DE-LA-CASA.md).
> Si algo de aquí las contradice, ganan ellas.

---

## 1. Los dos archivos que se cambian

| Archivo | Qué dice |
|---|---|
| `lib/config/app_config.dart` | nombre de la app, marca (logo y colores), **qué módulos se prenden** y cómo se llaman en el menú |
| `api/_lib/config.js` | lo mismo del lado del servidor, **más el mapa de tablas** (`TABLAS`) que usa el CRUD genérico |

Son **gemelos a propósito**: el panel no dibuja lo que está apagado y el
servidor además lo **niega** (404 "esa sección no está encendida"). Si solo
cambias uno, el otro te frena.

### Prender y apagar un módulo

```dart
// lib/config/app_config.dart
Modulo('citas',     'Citas y agenda', 'citas',     'giro'),            // prendido
Modulo('contratos', 'Contratos',      'contratos', 'giro', on: false), // apagado
```

```js
// api/_lib/config.js
citas:     { on: true,  nombre: 'Citas y agenda', grupo: 'giro' },
contratos: { on: false, nombre: 'Contratos',      grupo: 'giro' },
```

### Cambiarle el nombre a un módulo (lenguaje del cliente)

Una estética le dice "Servicios" a su catálogo; una ferretería, "Productos".
Se cambia el `nombre` en los dos archivos y ya: el menú, los títulos, los
estados vacíos, la ayuda y los mensajes de permiso lo usan solo.

```dart
Modulo('catalogo', 'Servicios y precios', 'catalogo', 'dia'),
```

### La marca

```dart
static const String logoTexto  = 'SS';              // 2–3 letras
static const Color  acento     = Color(0xFF2EE0AE); // saturación ≥ 70%, luz 50–65%
static const Color  acento2    = Color(0xFF4A8CFF);
static const Color  oscuroFondo= Color(0xFF0B1622); // con tinte, NUNCA #000000
```

**El servidor revisa los colores** (`api/_rutas/canvas.js`): rechaza los
lavados, el negro absoluto y los dorados/arenas/tierras, y dice por qué en
palabras. El dueño también los puede cambiar desde Página → Marca, y ahí pasan
por la misma revisión.

### Agregar una sección de datos nueva

El CRUD es genérico: una sección nueva son **tres pegotes**, nada de pantallas.

1. **La tabla**, en una migración nueva y **aditiva** (`db/migrations/00N_*.sql`).
   Tiene que llevar `id uuid`, `creado timestamptz` y `borrado boolean` (de eso
   viven la papelera y los filtros).

2. **El mapa** en `api/_lib/config.js → TABLAS`:

```js
mascotas: {
  modulo: 'mascotas',          // a qué módulo pertenece (para los permisos)
  etiqueta: 'nombre',          // con qué se nombra el renglón
  campos: ['nombre','especie','dueno_nombre','foto','notas'],
  monto: null,                 // o el campo de dinero, si el rol lleva tope
},
```

3. **La pantalla**, en `lib/pantallas/modulos.dart`, declarando los campos:

```dart
class Mascotas extends StatelessWidget {
  const Mascotas({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'mascotas', tabla: 'mascotas',
        titulo: 'Mascotas', icono: 'clientes',
        nombreSingular: 'mascota',
        vacioTexto: 'Aún no hay mascotas.',
        vacioQueHacer: 'Agrega la primera y aparece en la app.',
        campos: const [
          CampoDef('nombre', 'Cómo se llama', obligatorio: true),
          CampoDef('especie', 'Qué es', tipo: 'opciones',
              opciones: ['perro', 'gato', 'otro']),
          CampoDef('foto', 'Foto', tipo: 'foto'),
          CampoDef('notas', 'Notas', tipo: 'largo'),
        ],
        tituloFila: (f) => '${f['nombre']}',
      );
}
```

Y se registra en `lib/marco/pantallas.dart` (`'mascotas' => const Mascotas()`).

Con eso ya trae: lista, búsqueda, filtros, alta, edición, borrado con
confirmación, papelera, subida de fotos, importar/exportar, bitácora, permisos
por rol con 403 del servidor, y la herramienta del MCP (`listar`, `agregar`,
`cambiar` sirven para cualquier tabla del mapa).

Tipos de campo que ya existen: `texto`, `largo`, `numero`, `dinero`, `entero`,
`bool`, `fecha`, `cuando`, `foto`, `opciones`.

---

## 2. Conectarlo a la base que la app YA tiene

Hay dos caminos. El de la izquierda es el bueno cuando la app ya funciona:
**lo que llega funcionando no se toca, se conecta** (Ley del Panel §5 punto 24).

### Camino A — la app ya tiene su Postgres (lo normal)

1. Apunta `DATABASE_URL` a **la base de la app**.
2. Corre solo las migraciones del panel; son **aditivas** y no tocan lo que ya
   existe (todo es `create table if not exists`):

   ```bash
   DATABASE_URL='<la de la app>' node ops/migrar.js
   ```

   Lo que el panel agrega: `ajustes`, `personas`, `roles`, `persona_roles`,
   `sesiones`, `bitacora`, `papelera`, `archivos`, `pantallas`, `bloques`,
   `mcp_tokens`, `integraciones`, `push_*`, `avisos*`, `dispositivos`,
   y las de giro que uses.

3. **Las tablas que la app ya tenía se reusan**: en `TABLAS` apunta a la que
   existe y lista los campos **que de verdad tiene**.

   ```js
   // la app ya guardaba sus productos en "products"
   catalogo: { modulo: 'catalogo', etiqueta: 'name',
     campos: ['name','description','price','image_url','is_active'] },
   ```

   Nombre de tabla y de columnas se escriben tal cual están. El router genérico
   los usa como vienen; **no hay que renombrar nada en la app**.

4. Si a una tabla vieja le falta `borrado`, agrégala en tu migración:

   ```sql
   alter table products add column if not exists borrado boolean not null default false;
   ```

   Sin esa columna no hay papelera (y el listado truena): es el único cambio
   que el panel pide sobre lo que ya existía.

### Camino B — base nueva (app nueva)

```bash
# 1. crea el proyecto de Neon y saca su cadena
# 2. migra y siembra
DATABASE_URL='<la nueva>' node ops/migrar.js
DATABASE_URL='<la nueva>' node ops/sembrar.js   # OJO: siembra datos de ejemplo
```

`ops/sembrar.js` es **solo para demos**. En una app de cliente no se corre:
los datos reales los mete el dueño desde su panel o por Importar.

---

## 3. Variables (todas en Vercel, ninguna en el repo)

| Variable | Para qué | Quién la pone |
|---|---|---|
| `DATABASE_URL` | la base de la app | quien monta |
| `SESSION_SECRET` | firma las sesiones y los tokens | se genera (32 bytes al azar) |
| `PANEL_CLAVE_INICIAL` | **la primera clave del dueño** | **la escoge Luis**, nunca se inventa |
| `CASA_PANEL_TOKEN` | acceso de soporte de la casa | se genera |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | avisos push **propios de esta app** | se generan, una vez por app |
| `VAPID_SUBJECT` | contacto del push (`mailto:`) | quien monta |
| `CRON_SECRET` | protege el cron de avisos programados | se genera |
| `BLOB_READ_WRITE_TOKEN` | fotos y archivos | lo inyecta Vercel al ligar el Blob |
| `COMPOSIO_CONSUMER_KEY` | integraciones del dueño | de `/etc/vulcano/composio.env`, **solo a variables de Vercel** |

Generar las llaves de una app nueva:

```bash
node -e "
const c=require('crypto');
const {publicKey,privateKey}=c.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65);
console.log('VAPID_PUBLIC_KEY =', Buffer.from(pub).toString('base64url'));
console.log('VAPID_PRIVATE_KEY=', privateKey.export({format:'jwk'}).d);
console.log('SESSION_SECRET   =', c.randomBytes(32).toString('base64url'));
console.log('CASA_PANEL_TOKEN =', 'casa_'+c.randomBytes(24).toString('base64url'));
console.log('CRON_SECRET      =', c.randomBytes(24).toString('base64url'));
"
```

**Las llaves VAPID son por app.** Si dos apps comparten llaves, los avisos de
una se le caen a la otra.

---

## 4. El MCP de la app

Ya viene hecho en `/api/mcp` (Streamable HTTP, JSON-RPC 2.0). No hay que
programarlo: hereda las herramientas y **respeta los roles** del panel.

- La llave la genera el dueño en **Conexión con tus IAs**, y la regenera ahí
  mismo si se le filtra (la anterior muere al instante).
- Herramientas que ya trae: `que_hacer_hoy`, `buscar`, `listar`, `agregar`,
  `cambiar`, `mandar_aviso`, `bitacora`.
- Para agregarle una propia, se mete en `HERRAMIENTAS` en `api/_rutas/mcp.js`
  con su `modulo` y su `accion`: así el 403 le aplica igual que al panel.

Probarlo:

```bash
curl -s https://<la-app>/api/mcp -H 'content-type: application/json' \
 -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"prueba","version":"1"}}}'

curl -s https://<la-app>/api/mcp -H 'content-type: application/json' \
 -H "authorization: Bearer <la llave>" \
 -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
```

---

## 5. Los avisos push en la app de usuarios

La app del cliente necesita dos cosas, que están de ejemplo en
`web/sw-app.js` y `web/app-ejemplo.html`:

1. Un **service worker** que atienda `push` y `notificationclick`, y que le
   avise al panel cuando el aviso se abre
   (`GET /api/push/abierto?id=…`, de ahí sale el conteo de "abiertos").
2. El **alta de la suscripción**: pedir `GET /api/push/llave`, suscribirse con
   esa llave y mandar el resultado a `POST /api/push/suscribir`.

Si la app es Flutter, el service worker va igual en `web/` y la suscripción se
hace con `dart:js_interop`. **El `grupo` que mandes al suscribir es con el que
el dueño va a poder segmentar** ("clientes", "repartidores", "socios").

---

## 6. Canvas: que el panel edite la app de verdad

El Canvas no adivina: lee y escribe `pantallas` y `bloques`. Para que sirva en
la app del cliente:

1. Siembra una fila en `pantallas` por cada pantalla pública, con el
   `modulo_control` que la gobierna.
2. Siembra sus `bloques` (`texto`, `imagen`, `boton`, `carrusel`, `video`,
   `seccion`), y guarda en `original` el mismo contenido: de ahí vive
   **"Restaurar lo original"**.
3. En la app, lee `GET /api/app/pantallas` y dibuja con eso (marca, secciones
   prendidas y bloques visibles). `web/app-ejemplo.html` lo hace en 40 líneas.

La prueba de que quedó: cambias un texto en el panel, lo ves en la app, tocas
Restaurar y vuelve. Está automatizado en `pruebas/api.test.js`.

---

## 7. Desplegarlo

```bash
# 1. proyecto de Vercel ligado al repo de la app, produccion PUBLICA
#    (sin Vercel Authentication ni Deployment Protection)
# 2. Node 24 en package.json -> engines
# 3. el build baja Flutter solo: ops/build-vercel.sh
vercel deploy --prod --yes --token "$VERCEL_TOKEN"
```

`vercel.json` ya trae: el reescrito de `/api/*` al router único, el de la PWA
al `index.html`, `Service-Worker-Allowed` para el service worker, y el cron de
avisos programados cada 5 minutos.

**La app de usuarios y el panel se entregan por separado.** La app **nunca**
lleva liga ni botón al panel (Ley del Panel §3 punto 13).

---

## 8. Lista de verificación antes de entregar

- [ ] `flutter analyze` sin nada
- [ ] `flutter test test/tamanos_test.dart` en verde (los diales de la casa)
- [ ] `node pruebas/api.test.js` en verde contra una base de prueba
- [ ] `flutter build web --release` sin errores
- [ ] producción abre **sin login de Vercel**
- [ ] capturas con sesión en **390, 768, 1024 y 1440**, en claro y en oscuro,
      vistas a ojo: nada de una letra por renglón, nada desbordado, nada estirado
- [ ] **una edición de verdad**, guardada y revertida, comprobada en la app pública
- [ ] entrar, salir y volver a entrar; **el dueño cambia su clave**;
      alta y baja de un colaborador; **un rol por atributo** que ve solo lo suyo
      y al que el servidor le niega lo demás
- [ ] el MCP contesta con su llave, y la llave se regenera
- [ ] `PANEL_CLAVE_INICIAL` **es la que escogió Luis**, y no quedó ninguna clave
      de quien montó
- [ ] la liga va **junto con su clave** en el mismo mensaje, en un dominio que
      no dependa del login de Vercel
- [ ] pasa Impeccable y el MUST-500

---

## 9. Lo que NUNCA va en el panel del cliente

Despliegues, prompts, base de datos, llaves, bóveda, salud del servidor y
registros técnicos. Eso lo ve Luis en la oficina de la app en la V Business
Suite. Las integraciones del dueño sí van (Nivel 2), pero **sin ver jamás
llaves de la casa**.
