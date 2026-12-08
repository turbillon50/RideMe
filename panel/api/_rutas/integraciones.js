// NIVEL 2 — Integraciones del dueño vía Composio, con SU PROPIO user_id.
// Nunca las cuentas de la casa. Si Composio no puede, se dice con su respuesta real.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige } = require('../_lib/roles');
const { CONFIG } = require('../_lib/config');

const BASE = 'https://backend.composio.dev/api/v3';

// El dueño de ESTA app es su propio usuario de Composio: nunca se mezcla con otras apps.
function usuarioComposio() {
  return `panel-maestro:${CONFIG.id}`;
}

function llave() {
  // Composio acepta la llave de proyecto (ak_) en x-api-key.
  // La llave de consumidor (ck_, COMPOSIO_CONSUMER_KEY) está en la bóveda
  // pero el servicio la rechaza: 401 código 801 como x-api-key y 2113
  // ("Invalid or revoked user API key") como x-user-api-key. Medido el
  // 2-dic-2026. Si solo está la de consumidor, se intenta igual y el panel
  // muestra la respuesta real. Las cuentas del dueño van con su user_id,
  // nunca mezcladas con las de la casa.
  return process.env.COMPOSIO_API_KEY || process.env.COMPOSIO_CONSUMER_KEY || null;
}

async function composio(ruta, opciones = {}) {
  const k = llave();
  if (!k) {
    return { ok: false, codigo: 503,
      error: 'Las conexiones con tus cuentas no están configuradas todavía.' };
  }
  try {
    const r = await fetch(BASE + ruta, {
      ...opciones,
      headers: {
        'x-api-key': k,
        'content-type': 'application/json',
        ...(opciones.headers || {}),
      },
    });
    const texto = await r.text();
    let cuerpoJson = null;
    try { cuerpoJson = texto ? JSON.parse(texto) : null; } catch { cuerpoJson = { crudo: texto.slice(0, 400) }; }
    return { ok: r.ok, codigo: r.status, datos: cuerpoJson };
  } catch (e) {
    return { ok: false, codigo: 502, error: 'No se pudo hablar con el servicio de conexiones: ' + e.message };
  }
}

async function aseguraFilas() {
  for (const i of CONFIG.integraciones) {
    await q(
      `insert into integraciones (app, nombre) values ($1,$2) on conflict (app) do nothing`,
      [i.app, i.nombre]);
  }
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo } = ctx;
  const partes = ruta.split('/');

  // ── Lista: que esta conectado ───────────────────────────────────────────────
  if (metodo === 'GET' && !partes[1]) {
    exige(yo, 'integraciones', 'ver');
    await aseguraFilas();
    const filas = await q(`select app, nombre, estado, connected_account_id, usuario_composio,
                                  ultimo_error, actualizado from integraciones order by nombre`);
    // Se confirma contra Composio: lo que diga el servicio es la verdad.
    const r = await composio(`/connected_accounts?user_ids=${encodeURIComponent(usuarioComposio())}`);
    let vivas = null;
    if (r.ok && r.datos) {
      const items = r.datos.items || r.datos.data || [];
      vivas = items.map((c) => ({
        id: c.id,
        app: (c.toolkit && (c.toolkit.slug || c.toolkit.name) || c.appName || '').toLowerCase(),
        estado: c.status || c.connectionStatus,
      }));
      for (const v of vivas) {
        if (!v.app) continue;
        await q(
          `update integraciones set estado = $2, connected_account_id = $3,
                  usuario_composio = $4, actualizado = now()
            where app = $1`,
          [v.app, String(v.estado || '').toUpperCase() === 'ACTIVE' ? 'conectada' : 'pendiente',
           v.id, usuarioComposio()]);
      }
    }
    const frescas = await q(`select app, nombre, estado, connected_account_id, usuario_composio,
                                    ultimo_error, actualizado from integraciones order by nombre`);
    return ok(res, {
      integraciones: frescas,
      usuario: usuarioComposio(),
      servicio: r.ok ? 'responde' : 'no responde',
      servicio_detalle: r.ok ? null : (r.error || `El servicio contestó ${r.codigo}.`),
      cuentas_vivas: vivas,
      // la respuesta tal cual, sin adornar, para que se vea que se midio
      respuesta_cruda: r.ok ? undefined : r.datos,
    });
  }

  // ── Conectar: devuelve el link de autorizacion del dueño ────────────────────
  if (partes[1] === 'conectar' && metodo === 'POST') {
    exige(yo, 'integraciones', 'editar');
    const b = await cuerpo(req);
    const app = String(b.app || '').toLowerCase();
    const cual = CONFIG.integraciones.find((i) => i.app === app);
    if (!cual) return json(res, 400, { error: 'Esa cuenta no está en la lista del panel.' });

    // v3: se necesita un auth_config del toolkit y luego se inicia la conexion.
    const cfg = await composio(`/auth_configs?toolkit_slug=${encodeURIComponent(app)}`);
    let authConfigId = null;
    if (cfg.ok && cfg.datos) {
      const items = cfg.datos.items || cfg.datos.data || [];
      if (items.length) authConfigId = items[0].id || items[0].nanoid;
    }
    if (!authConfigId) {
      const creada = await composio('/auth_configs', {
        method: 'POST',
        body: JSON.stringify({ toolkit: { slug: app }, auth_config: { type: 'use_composio_managed_auth' } }),
      });
      if (creada.ok && creada.datos) {
        authConfigId = (creada.datos.auth_config && creada.datos.auth_config.id) || creada.datos.id;
      }
      if (!authConfigId) {
        await q(`update integraciones set ultimo_error = $2, actualizado = now() where app = $1`,
          [app, `Composio contestó ${creada.codigo}`]);
        return json(res, 502, {
          error: `${cual.nombre} no se pudo preparar para conectarse.`,
          detalle_real: creada.datos || creada.error,
          codigo_servicio: creada.codigo,
        });
      }
    }

    const ini = await composio('/connected_accounts', {
      method: 'POST',
      body: JSON.stringify({
        auth_config: { id: authConfigId },
        connection: { user_id: usuarioComposio() },
      }),
    });
    if (!ini.ok) {
      await q(`update integraciones set ultimo_error = $2, actualizado = now() where app = $1`,
        [app, `Composio contestó ${ini.codigo}`]);
      return json(res, 502, {
        error: `${cual.nombre} no se pudo conectar ahora.`,
        detalle_real: ini.datos || ini.error,
        codigo_servicio: ini.codigo,
      });
    }
    const d = ini.datos || {};
    const liga = d.redirect_url || d.redirectUrl
      || (d.connectionData && d.connectionData.val && d.connectionData.val.redirectUrl) || null;
    const cuentaId = d.id || d.connected_account_id || null;
    await q(
      `update integraciones set estado = 'pendiente', connected_account_id = $2,
              usuario_composio = $3, ultimo_error = null, actualizado = now() where app = $1`,
      [app, cuentaId, usuarioComposio()]);
    await anota(yo, 'integraciones', 'conecto', 'cuenta', app, { nombre: cual.nombre });
    return ok(res, {
      app, nombre: cual.nombre, liga_autorizacion: liga, cuenta_id: cuentaId,
      aviso: liga ? 'Abre la liga y autoriza con tu propia cuenta.'
                  : 'El servicio no regresó liga de autorización.',
    });
  }

  // ── Desconectar / revocar ───────────────────────────────────────────────────
  if (partes[1] === 'desconectar' && metodo === 'POST') {
    exige(yo, 'integraciones', 'editar');
    const b = await cuerpo(req);
    const app = String(b.app || '').toLowerCase();
    const fila = await uno(`select * from integraciones where app = $1`, [app]);
    if (!fila) return json(res, 404, { error: 'Esa cuenta no está en la lista.' });
    let detalle = null;
    if (fila.connected_account_id) {
      const r = await composio(`/connected_accounts/${fila.connected_account_id}`, { method: 'DELETE' });
      if (!r.ok) detalle = r.datos || r.error;
    }
    await q(
      `update integraciones set estado = 'desconectada', connected_account_id = null,
              ultimo_error = $2, actualizado = now() where app = $1`,
      [app, detalle ? 'El servicio no confirmó la desconexión' : null]);
    await anota(yo, 'integraciones', 'desconecto', 'cuenta', app, { nombre: fila.nombre });
    return ok(res, { listo: true, app, detalle_real: detalle });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, usuarioComposio };
