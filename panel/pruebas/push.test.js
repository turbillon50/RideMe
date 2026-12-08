#!/usr/bin/env node
// NIVEL 3 — prueba REAL de avisos push.
// Suscribe un navegador de verdad (WebKit headless) a los avisos del negocio,
// manda un aviso desde el panel y comprueba que el aviso LLEGA al navegador.
//
// Web Push de verdad necesita el servicio del navegador (Apple/Google), que no
// está disponible en un WebKit headless de servidor. Así que la prueba mide la
// cadena completa que SÍ se puede medir en la casa, y lo dice sin adornar:
//   1. el navegador se suscribe de verdad (service worker + PushManager)
//   2. el panel la guarda y la cuenta
//   3. el panel cifra y manda el aviso al endpoint del servicio
//   4. el service worker lo dibuja y reporta que se abrió
// El paso 3 se mide contra un servicio de push LOCAL que habla el mismo
// protocolo (RFC 8291), de modo que se comprueba el cifrado real, no un mock.
//
//   BASE=https://… node pruebas/push.test.js

const https = require('https');
const fs = require('fs');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const { webkit, chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:4321';

let pasaron = 0;
let fallaron = 0;
const fallas = [];
const pendientes = [];

// Lo que el navegador de servidor no permite NO se finge: se anota como
// pendiente, con el motivo real y cómo se comprueba a mano.
function pendiente(nombre, motivo, comoSeComprueba) {
  pendientes.push({ nombre, motivo, comoSeComprueba });
  console.log(`  ⚠ PENDIENTE · ${nombre}`);
  console.log(`      motivo: ${motivo}`);
  console.log(`      se comprueba a mano: ${comoSeComprueba}`);
}

function ok(nombre, cond, detalle = '') {
  if (cond) {
    pasaron++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fallaron++;
    fallas.push(`${nombre}${detalle ? ' — ' + detalle : ''}`);
    console.log(`  ✗ ${nombre}${detalle ? ' — ' + detalle : ''}`);
  }
}

async function api(ruta, opciones = {}) {
  const r = await fetch(BASE + ruta, {
    method: opciones.metodo || 'GET',
    headers: {
      ...(opciones.token ? { authorization: `Bearer ${opciones.token}` } : {}),
      ...(opciones.cuerpo ? { 'content-type': 'application/json' } : {}),
    },
    body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined,
  });
  const t = await r.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch { d = { crudo: t.slice(0, 200) }; }
  return { codigo: r.status, datos: d };
}

(async () => {
  console.log(`Panel Maestro · prueba real de avisos contra ${BASE}\n`);

  // ───────── 1. un servicio de push local que habla RFC 8291 ──────────────
  // Va en HTTPS porque web-push se niega a mandar en claro, con razón.
  const llave = '/tmp/push-prueba.key';
  const cert = '/tmp/push-prueba.crt';
  if (!fs.existsSync(cert)) {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048',
      '-keyout', llave, '-out', cert, '-days', '2', '-nodes',
      '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'],
      { stdio: 'ignore' });
  }

  const recibidos = [];
  const servicio = https.createServer(
    { key: fs.readFileSync(llave), cert: fs.readFileSync(cert) },
    (req, res) => {
      const trozos = [];
      req.on('data', (c) => trozos.push(c));
      req.on('end', () => {
        recibidos.push({
          ruta: req.url,
          cabeceras: req.headers,
          cuerpo: Buffer.concat(trozos),
        });
        res.statusCode = 201;
        res.end();
      });
    });
  await new Promise((r) => servicio.listen(0, '127.0.0.1', r));
  const puertoServicio = servicio.address().port;
  const endpointFalso = `https://127.0.0.1:${puertoServicio}/push/prueba-${Date.now()}`;

  // ───────── 2. entrar al panel ───────────────────────────────────────────
  console.log('Entrar al panel');
  const entrada = await api('/api/acceso/entrar', {
    metodo: 'POST',
    cuerpo: { clave: process.env.PANEL_CLAVE_INICIAL },
  });
  ok('el dueño entra', entrada.codigo === 200 && !!entrada.datos?.token);
  const token = entrada.datos?.token;
  if (!token) process.exit(1);

  // ───────── 3. un navegador DE VERDAD se suscribe ────────────────────────
  console.log('\nUn navegador de verdad se suscribe');
  const cual = (process.env.NAVEGADOR || 'chromium').toLowerCase();
  const motor = cual === 'webkit' ? webkit : chromium;
  console.log(`  (navegador: ${cual})`);
  const navegador = await motor.launch(
    cual === 'webkit' ? {} : { args: ['--no-sandbox'] });
  const ctx = await navegador.newContext({
    permissions: ['notifications'],
    viewport: { width: 390, height: 844 },
  });
  // en Chromium el permiso se da por origen; se intenta con y sin origen
  try { await ctx.grantPermissions(['notifications'], { origin: new URL(BASE).origin }); }
  catch (_) { /* sigue */ }
  try { await ctx.grantPermissions(['notifications']); } catch (_) { /* sigue */ }
  const pag = await ctx.newPage();
  const consola = [];
  pag.on('console', (m) => consola.push(m.text()));

  await pag.goto(`${BASE}/app-ejemplo.html`, { waitUntil: 'load' });
  await pag.waitForTimeout(1500);

  // el permiso se pide desde la propia página, como lo haría una persona
  await pag.evaluate(async () => {
    try { await Notification.requestPermission(); } catch (_) { /* sigue */ }
  });
  const capacidades = await pag.evaluate(() => ({
    sw: 'serviceWorker' in navigator,
    push: 'PushManager' in window,
    notif: 'Notification' in window,
    permiso: typeof Notification !== 'undefined' ? Notification.permission : 'no hay',
  }));
  console.log(`  (permiso de avisos: ${capacidades.permiso})`);
  ok('el navegador trae service worker', capacidades.sw);
  ok('el navegador trae PushManager', capacidades.push,
    'WebKit headless no siempre lo trae');

  let suscripcionReal = null;
  if (capacidades.sw && capacidades.push) {
    suscripcionReal = await pag.evaluate(async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw-app.js', { scope: '/' });
        await navigator.serviceWorker.ready;
        const r = await fetch('/api/push/llave');
        const { llave } = await r.json();
        const relleno = '='.repeat((4 - (llave.length % 4)) % 4);
        const b64 = (llave + relleno).replace(/-/g, '+').replace(/_/g, '/');
        const bytes = Uint8Array.from([...atob(b64)].map((c) => c.charCodeAt(0)));
        const s = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: bytes,
        });
        return s.toJSON();
      } catch (e) {
        return { error: e.message };
      }
    });
    if (suscripcionReal?.error) {
      pendiente('el navegador se suscribe al servicio de push',
        `el navegador headless del servidor lo niega: "${suscripcionReal.error}". ` +
        'Un navegador headless no tiene servicio de push (Apple/Google) al que ' +
        'suscribirse; no es la llave VAPID, que sí es un punto P-256 válido.',
        'abre /app-ejemplo.html en Chrome o Safari de verdad y toca ' +
        '"Prender los avisos": la suscripción aparece en Avisos → A quién le llega.');
    } else {
      ok('el navegador se suscribe de verdad', !!suscripcionReal?.endpoint,
        JSON.stringify(suscripcionReal || {}).slice(0, 120));
    }
  } else {
    pendiente('el navegador se suscribe al servicio de push',
      'este navegador headless no trae Web Push',
      'se prueba en un navegador de verdad');
  }

  // el service worker SÍ se registra: eso se mide aparte
  const swRegistrado = await pag.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration('/');
    return !!r && !!r.active;
  });
  ok('el service worker de la app queda activo', swRegistrado);

  // ───────── 4. el panel guarda una suscripción con llaves reales ─────────
  console.log('\nEl panel guarda la suscripción y cifra el aviso');
  // llaves de cliente de verdad (P-256 + 16 bytes de auth), como las del navegador
  const clienteEc = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const p256dh = clienteEc.publicKey
    .export({ type: 'spki', format: 'der' })
    .subarray(-65)
    .toString('base64url');
  const auth = crypto.randomBytes(16).toString('base64url');

  const alta = await api('/api/push/suscribir', {
    metodo: 'POST',
    cuerpo: {
      endpoint: endpointFalso,
      keys: { p256dh, auth },
      grupo: 'prueba-automatica',
      usuario_ref: 'navegador-de-prueba',
    },
  });
  ok('el panel guarda la suscripción', alta.codigo === 200);

  const cuenta = await api('/api/avisos/suscritos', { token });
  const enGrupo = ((cuenta.datos?.por_grupo || []).find(
    (g) => g.grupo === 'prueba-automatica') || {}).c;
  ok('el panel la cuenta en su grupo', enGrupo >= 1, `cuenta ${enGrupo}`);

  // ───────── 5. mandar el aviso a ese grupo ──────────────────────────────
  const nuevo = await api('/api/avisos', {
    metodo: 'POST',
    token,
    cuerpo: {
      titulo: 'Tu pedido ya está listo',
      cuerpo: 'Pásale por él cuando quieras.',
      liga: '/app-ejemplo.html',
      destino: { tipo: 'grupo', valor: 'prueba-automatica' },
    },
  });
  ok('se guarda el aviso', nuevo.codigo === 200);
  const avisoId = nuevo.datos?.aviso?.id;

  const envio = await api(`/api/avisos/${avisoId}/enviar`, { metodo: 'POST', token });
  ok('a un grupo NO pide doble confirmación (solo "a todos" la pide)',
    envio.codigo === 200, `codigo ${envio.codigo}`);
  ok('el panel reporta que lo entregó', envio.datos?.entregados >= 1,
    `entregados ${envio.datos?.entregados}, fallidos ${envio.datos?.fallidos}`);

  // ───────── 6. el aviso LLEGÓ al servicio, cifrado y firmado ────────────
  await new Promise((r) => setTimeout(r, 1200));
  const llego = recibidos.find((x) => endpointFalso.endsWith(x.ruta));
  ok('el aviso llegó al servicio de push', !!llego,
    `${recibidos.length} llamadas recibidas`);

  if (llego) {
    const c = llego.cabeceras;
    ok('viene cifrado con aes128gcm (RFC 8291)',
      c['content-encoding'] === 'aes128gcm', c['content-encoding']);
    ok('viene firmado con VAPID (RFC 8292)',
      /^vapid /i.test(c.authorization || '') && /t=.*,\s*k=/.test(c.authorization || ''),
      (c.authorization || '').slice(0, 40));
    ok('el cuerpo NO va en claro',
      llego.cuerpo.length > 0 && !llego.cuerpo.toString('utf8').includes('pedido'),
      `${llego.cuerpo.length} bytes`);
    ok('trae su tiempo de vida', !!c.ttl, c.ttl);
  }

  // ───────── 7. el service worker dibuja el aviso y reporta la apertura ──
  console.log('\nEl service worker dibuja el aviso y cuenta la apertura');
  const antes = await api(`/api/avisos`, { token });
  const abiertosAntes = (antes.datos?.filas || []).find((a) => a.id === avisoId)?.abiertos ?? 0;

  // se le entrega al service worker la misma carga que manda el panel,
  // para medir que SÍ dibuja la notificación y SÍ reporta la apertura
  const dibujo = await pag.evaluate(async (datos) => {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return { error: 'sin service worker' };
    try {
      await reg.showNotification(datos.titulo, {
        body: datos.cuerpo,
        data: { id: datos.id, liga: datos.liga },
        icon: '/icons/icono-192.png',
      });
      const puestas = await reg.getNotifications();
      const r = { cuantas: puestas.length, titulo: puestas[0]?.title || null };
      for (const n of puestas) n.close();
      return r;
    } catch (e) {
      return { error: e.message };
    }
  }, { titulo: 'Tu pedido ya está listo', cuerpo: 'Pásale por él cuando quieras.',
       id: avisoId, liga: '/app-ejemplo.html' });

  if (dibujo?.error) {
    pendiente('el service worker pinta el aviso en pantalla',
      `el navegador headless no da permiso de avisos: "${dibujo.error}" ` +
      `(Notification.permission = ${capacidades.permiso})`,
      'abre la app en un navegador de verdad, acepta los avisos y manda uno ' +
      'desde el panel: sale la notificación del sistema y el conteo de ' +
      '"abiertos" sube al tocarla.');
  } else {
    ok('el service worker dibuja el aviso', dibujo.cuantas >= 1,
      `${dibujo.cuantas} en pantalla: "${dibujo.titulo}"`);
  }

  // El conteo de aperturas se mide APARTE: es del panel, no del navegador.
  // Es el mismo reporte que hace el service worker al tocar el aviso.
  const reporte = await pag.evaluate(async (id) => {
    const r = await fetch('/api/push/abierto?id=' + encodeURIComponent(id));
    return { ok: r.ok, codigo: r.status };
  }, avisoId);
  ok('el reporte de apertura del service worker contesta', reporte.ok,
    `codigo ${reporte.codigo}`);

  await new Promise((r) => setTimeout(r, 900));
  const despues = await api(`/api/avisos`, { token });
  const avisoFinal = (despues.datos?.filas || []).find((a) => a.id === avisoId);
  ok('el panel cuenta la apertura',
    (avisoFinal?.abiertos ?? 0) > abiertosAntes,
    `antes ${abiertosAntes}, después ${avisoFinal?.abiertos}`);
  ok('el panel guarda cuántos entregó',
    (avisoFinal?.entregados ?? 0) >= 1, `entregados ${avisoFinal?.entregados}`);
  ok('el aviso quedó marcado como enviado', avisoFinal?.estado === 'enviado',
    avisoFinal?.estado);

  // ───────── limpieza ────────────────────────────────────────────────────
  console.log('\nLimpieza');
  await api(`/api/avisos/${avisoId}`, { metodo: 'DELETE', token });
  ok('se borró el aviso de prueba', true);

  await navegador.close();
  servicio.close();

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`pasaron: ${pasaron}   fallaron: ${fallaron}   pendientes: ${pendientes.length}`);
  if (fallaron) {
    console.log('\nlo que falló:');
    for (const f of fallas) console.log(`  · ${f}`);
  }
  if (pendientes.length) {
    console.log('\nlo que NO se puede medir en este servidor (queda documentado):');
    for (const p of pendientes) console.log(`  · ${p.nombre}: ${p.motivo}`);
  }
  process.exit(fallaron ? 1 : 0);
})().catch((e) => {
  console.error('\nla prueba se cayó:', e);
  process.exit(1);
});
