#!/usr/bin/env node
// Capturas con la sesión abierta, en 390, 768, 1024 y 1440, en claro y oscuro,
// de cada módulo del panel. Ley del Panel §6 punto 25.
//
//   BASE=http://127.0.0.1:4321 SALIDA=/var/www/propuestas/panel-maestro node pruebas/capturas.js

const fs = require('fs');
const path = require('path');
const { webkit } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const SALIDA = process.env.SALIDA || '/var/www/propuestas/panel-maestro';
const ANCHOS = [390, 768, 1024, 1440];
const TEMAS = ['oscuro', 'claro'];

// alto por ancho: en celular se alarga para que entre el contenido
const ALTO = { 390: 1000, 768: 1000, 1024: 860, 1440: 950 };

const MODULOS = [
  'inicio', 'pendientes', 'catalogo', 'clientes', 'datos',
  'pedidos', 'citas', 'caja', 'inventario', 'promociones', 'soporte',
  'sucursales', 'reportes',
  'pagina', 'archivos',
  'mapas', 'donde', 'camaras', 'dispositivos',
  'conexion', 'integraciones', 'avisos',
  'accesos', 'papelera', 'bitacora',
  'perfil', 'ayuda',
];

async function sacaToken() {
  const clave = process.env.PANEL_CLAVE_INICIAL;
  if (!clave) throw new Error('falta PANEL_CLAVE_INICIAL');
  const r = await fetch(`${BASE}/api/acceso/entrar`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ clave }),
  });
  const d = await r.json();
  if (!r.ok || !d.token) throw new Error('no se pudo entrar: ' + JSON.stringify(d).slice(0, 200));
  return d.token;
}

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const token = await sacaToken();
  console.log('sesión lista');

  const navegador = await webkit.launch();
  let hechas = 0;
  const vacias = [];

  // ── la pantalla de entrada (sin sesión) ──
  for (const tema of TEMAS) {
    for (const ancho of [390, 1440]) {
      const ctx = await navegador.newContext({
        viewport: { width: ancho, height: ALTO[ancho] },
        deviceScaleFactor: 2,
        locale: 'es-MX',
      });
      const pag = await ctx.newPage();
      await pag.addInitScript(`localStorage.setItem('panel_maestro_tema', '${tema}');`);
      await pag.goto(BASE, { waitUntil: 'load' });
      await pag.waitForTimeout(3500);
      const archivo = path.join(SALIDA, `entrar-${ancho}-${tema}.png`);
      await pag.screenshot({ path: archivo });
      hechas++;
      await ctx.close();
      console.log(`  entrar ${ancho} ${tema}`);
    }
  }

  // ── cada módulo, con sesión ──
  for (const tema of TEMAS) {
    for (const ancho of ANCHOS) {
      const ctx = await navegador.newContext({
        viewport: { width: ancho, height: ALTO[ancho] },
        deviceScaleFactor: 2,
        locale: 'es-MX',
        permissions: [],
      });
      const pag = await ctx.newPage();
      await pag.addInitScript(`
        localStorage.setItem('panel_maestro_token', ${JSON.stringify(token)});
        localStorage.setItem('panel_maestro_tema', ${JSON.stringify(tema)});
      `);

      for (const m of MODULOS) {
        // ?seccion= y no #ancla: Flutter web se come el ancla al arrancar.
        await pag.goto(`${BASE}/?seccion=${m}`, { waitUntil: 'load' });
        // el panel arranca, pide sus datos y pinta
        await pag.waitForTimeout(m === 'mapas' || m === 'donde' ? 5200 : 3200);

        const archivo = path.join(SALIDA, `${m}-${ancho}-${tema}.png`);
        await pag.screenshot({ path: archivo });
        const peso = fs.statSync(archivo).size;
        // una captura casi vacía es sospechosa: se apunta para revisarla
        if (peso < 14000) vacias.push(`${m}-${ancho}-${tema} (${peso} B)`);
        hechas++;
      }
      console.log(`  ${ancho} ${tema}: ${MODULOS.length} módulos`);
      await ctx.close();
    }
  }

  await navegador.close();

  console.log(`\ncapturas: ${hechas} en ${SALIDA}`);
  if (vacias.length) {
    console.log('\nposiblemente vacías (revisar a ojo):');
    for (const v of vacias) console.log('  · ' + v);
  }
  fs.writeFileSync(
    path.join(SALIDA, 'capturas.json'),
    JSON.stringify({ cuando: new Date().toISOString(), hechas, anchos: ANCHOS, temas: TEMAS,
      modulos: MODULOS, sospechosas: vacias }, null, 2)
  );
})().catch((e) => {
  console.error('las capturas se cayeron:', e.message);
  process.exit(1);
});
