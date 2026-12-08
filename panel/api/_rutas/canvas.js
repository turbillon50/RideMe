// NIVEL 1 — Canvas: ver cada pantalla de la app como la ve el usuario y editarla.
// Pestañas Marca, Portada, Carrusel, Video y Secciones, con Restaurar lo original.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige, Negado } = require('../_lib/roles');
const { CONFIG } = require('../_lib/config');

// Los acentos tienen que cumplir la Ley de la Casa §9: saturacion >= 70%,
// luminosidad 50-65%, y nada de champan, cafe, arena ni tierra.
function hslDeHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const dd = max - min;
    s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min);
    if (max === r) h = ((g - b) / dd + (g < b ? 6 : 0));
    else if (max === g) h = (b - r) / dd + 2;
    else h = (r - g) / dd + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function revisaAcento(hex, comoSeLlama) {
  const c = hslDeHex(hex);
  if (!c) throw new Negado(`El color de ${comoSeLlama} no se entiende. Usa algo como #2BD9A8.`, 400);
  if (c.s < 70) {
    throw new Negado(
      `Ese color de ${comoSeLlama} se ve lavado. La casa pide colores vivos: súbele la intensidad.`, 400);
  }
  if (c.l < 45 || c.l > 70) {
    throw new Negado(
      `Ese color de ${comoSeLlama} está muy ${c.l < 45 ? 'oscuro' : 'claro'}. La casa lo quiere entre medio y luminoso.`, 400);
  }
  // champan / cafe / arena / tierra: matices 20-55 con poca saturacion ya cayeron arriba,
  // pero los dorados y arenas saturados tambien estan prohibidos.
  if (c.h >= 25 && c.h <= 55) {
    throw new Negado(
      `Ese tono entra en los dorados y arenas, que la casa no usa. Escoge otro matiz.`, 400);
  }
  return true;
}

function revisaFondoOscuro(hex) {
  const c = hslDeHex(hex);
  if (!c) throw new Negado('El fondo oscuro no se entiende. Usa algo como #0B1622.', 400);
  if (c.l < 3) throw new Negado('El negro absoluto no se usa en la casa. Dale un matiz al fondo.', 400);
  if (c.l > 22) throw new Negado('Ese fondo no es oscuro. Bájale la luz.', 400);
  if (c.s < 8) throw new Negado('El fondo oscuro necesita matiz (azul noche, bosque, vino o grafito), no gris plano.', 400);
  if (c.h >= 25 && c.h <= 55) throw new Negado('Los cafés, arenas y tonos tierra no se usan en la casa.', 400);
  return true;
}

const MARCA_DEFECTO = {
  logo_texto: CONFIG.marca.logoTexto,
  logo_url: null,
  acento: CONFIG.marca.acento,
  acento2: CONFIG.marca.acento2,
  oscuro_fondo: CONFIG.marca.oscuroFondo,
  claro_fondo: CONFIG.marca.claroFondo,
  titulo_portada: 'Todo tu negocio, en una sola app',
  bajada_portada: 'Pide, agenda y sigue tus pedidos sin llamar a nadie.',
  secciones_publicas: { portada: true, catalogo: true, promociones: true, citas: true, contacto: true },
};

async function marcaActual() {
  const f = await uno(`select valor from ajustes where clave = 'marca'`);
  return { ...MARCA_DEFECTO, ...((f && f.valor) || {}) };
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo } = ctx;
  const partes = ruta.split('/');   // canvas / marca | pantallas | bloques | restaurar

  // ─────────────────────────── Marca ────────────────────────────────────────
  if (partes[1] === 'marca') {
    if (metodo === 'GET') {
      exige(yo, 'pagina', 'ver');
      return ok(res, { marca: await marcaActual(), defecto: MARCA_DEFECTO });
    }
    if (metodo === 'PUT' || metodo === 'PATCH') {
      exige(yo, 'pagina', 'publicar');
      const b = await cuerpo(req);
      if (b.acento) revisaAcento(b.acento, 'acento');
      if (b.acento2) revisaAcento(b.acento2, 'segundo acento');
      if (b.oscuro_fondo) revisaFondoOscuro(b.oscuro_fondo);
      const antes = await marcaActual();
      const nueva = { ...antes, ...b };
      await q(
        `insert into ajustes (clave, valor, actualizado) values ('marca',$1,now())
         on conflict (clave) do update set valor = $1, actualizado = now()`,
        [JSON.stringify(nueva)]);
      await anota(yo, 'pagina', 'publico-marca', 'marca', null,
        { cambios: Object.keys(b) });
      return ok(res, { marca: nueva });
    }
  }

  // ─────────────────────── Restaurar lo original ────────────────────────────
  if (partes[1] === 'restaurar' && metodo === 'POST') {
    exige(yo, 'pagina', 'publicar');
    const b = await cuerpo(req);
    if (b.que === 'marca') {
      await q(`insert into ajustes (clave, valor, actualizado) values ('marca',$1,now())
               on conflict (clave) do update set valor = $1, actualizado = now()`,
        [JSON.stringify(MARCA_DEFECTO)]);
      await anota(yo, 'pagina', 'restauro', 'marca', null, {});
      return ok(res, { marca: MARCA_DEFECTO });
    }
    // restaurar los bloques de una pantalla a su contenido original
    const pantalla = b.pantalla_id;
    if (!pantalla) return json(res, 400, { error: 'Falta decir qué pantalla restaurar.' });
    const bloques = await q(
      `select id, original from bloques where pantalla_id = $1 and original is not null`, [pantalla]);
    for (const bl of bloques) {
      await q(`update bloques set contenido = original, visible = true where id = $1`, [bl.id]);
    }
    await q(`update pantallas set visible = true where id = $1`, [pantalla]);
    await anota(yo, 'pagina', 'restauro', 'pantalla', pantalla, { bloques: bloques.length });
    return ok(res, { listo: true, bloques: bloques.length });
  }

  // ───────────────────────── Pantallas ──────────────────────────────────────
  if (partes[1] === 'pantallas') {
    if (metodo === 'GET') {
      exige(yo, 'pagina', 'ver');
      const pantallas = await q(`select * from pantallas order by orden, nombre`);
      const bloques = await q(`select * from bloques order by pantalla_id, orden`);
      const porPantalla = {};
      for (const b of bloques) (porPantalla[b.pantalla_id] ||= []).push(b);
      return ok(res, {
        marca: await marcaActual(),
        pantallas: pantallas.map((p) => ({ ...p, bloques: porPantalla[p.id] || [] })),
      });
    }
    if (metodo === 'PATCH' && partes[2]) {
      exige(yo, 'pagina', 'publicar');
      const b = await cuerpo(req);
      const p = await uno(
        `update pantallas set visible = coalesce($2,visible), nombre = coalesce($3,nombre),
                              orden = coalesce($4,orden)
          where id = $1 returning *`,
        [partes[2], b.visible ?? null, b.nombre || null, b.orden ?? null]);
      if (!p) return json(res, 404, { error: 'Esa pantalla no existe.' });
      await anota(yo, 'pagina', b.visible === false ? 'oculto-pantalla' : 'cambio-pantalla',
        'pantalla', p.id, { nombre: p.nombre, visible: p.visible });
      return ok(res, { pantalla: p });
    }
  }

  // ─────────────────────────── Bloques ──────────────────────────────────────
  if (partes[1] === 'bloques') {
    if (metodo === 'POST' && !partes[2]) {
      exige(yo, 'pagina', 'crear');
      const b = await cuerpo(req);
      if (!b.pantalla_id || !b.tipo) {
        return json(res, 400, { error: 'Falta decir en qué pantalla y de qué tipo es el bloque.' });
      }
      const contenido = JSON.stringify(b.contenido || {});
      const f = await uno(
        `insert into bloques (pantalla_id, tipo, orden, visible, contenido, original)
         values ($1,$2,coalesce($3,0),true,$4,$4) returning *`,
        [b.pantalla_id, b.tipo, b.orden ?? null, contenido]);
      await anota(yo, 'pagina', 'agrego-bloque', 'bloque', f.id, { pantalla: b.pantalla_id, tipo: b.tipo });
      return ok(res, { bloque: f });
    }
    if ((metodo === 'PATCH' || metodo === 'PUT') && partes[2]) {
      exige(yo, 'pagina', 'editar');
      const b = await cuerpo(req);
      const f = await uno(
        `update bloques set contenido = coalesce($2, contenido),
                            visible = coalesce($3, visible),
                            orden = coalesce($4, orden)
          where id = $1 returning *`,
        [partes[2], b.contenido ? JSON.stringify(b.contenido) : null,
         b.visible ?? null, b.orden ?? null]);
      if (!f) return json(res, 404, { error: 'Ese bloque ya no está.' });
      await anota(yo, 'pagina', 'cambio-bloque', 'bloque', f.id,
        { pantalla: f.pantalla_id, tipo: f.tipo });
      return ok(res, { bloque: f });
    }
    if (metodo === 'DELETE' && partes[2]) {
      exige(yo, 'pagina', 'borrar');
      const f = await uno(`select * from bloques where id = $1`, [partes[2]]);
      if (!f) return json(res, 404, { error: 'Ese bloque ya no está.' });
      await q(`insert into papelera (tabla, registro_id, etiqueta, datos, borrado_por)
               values ('bloques',$1,$2,$3,$4)`,
        [f.id, f.tipo + ' de ' + f.pantalla_id, JSON.stringify(f), yo.nombre]);
      await q(`delete from bloques where id = $1`, [partes[2]]);
      await anota(yo, 'pagina', 'borro-bloque', 'bloque', f.id, { pantalla: f.pantalla_id });
      return ok(res, { listo: true, a_papelera: true });
    }
    // reordenar de un jalon
    if (metodo === 'POST' && partes[2] === 'orden') {
      exige(yo, 'pagina', 'editar');
      const b = await cuerpo(req);
      for (const [i, id] of (b.ids || []).entries()) {
        await q(`update bloques set orden = $2 where id = $1`, [id, i]);
      }
      await anota(yo, 'pagina', 'reordeno', 'bloques', null, { cuantos: (b.ids || []).length });
      return ok(res, { listo: true });
    }
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, marcaActual, MARCA_DEFECTO, revisaAcento, revisaFondoOscuro, hslDeHex };
