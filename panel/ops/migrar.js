#!/usr/bin/env node
// Corre las migraciones de db/migrations en orden. Aditivas: se pueden repetir.
const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('falta DATABASE_URL'); process.exit(1); }
  const sql = neon(url);

  await sql.query(`create table if not exists migraciones (
    archivo text primary key, corrida timestamptz not null default now())`);

  const dir = path.join(__dirname, '..', 'db', 'migrations');
  const archivos = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const hechas = new Set((await sql.query('select archivo from migraciones')).map((r) => r.archivo));

  for (const a of archivos) {
    if (hechas.has(a)) { console.log('ya estaba:', a); continue; }
    const texto = fs.readFileSync(path.join(dir, a), 'utf8');
    // se corre sentencia por sentencia: neon-http no acepta varias en un query
    const sentencias = partir(texto);
    console.log(`→ ${a} (${sentencias.length} sentencias)`);
    for (const s of sentencias) {
      try { await sql.query(s); }
      catch (e) { console.error('  falló:', s.slice(0, 90).replace(/\s+/g, ' '), '\n  ', e.message); throw e; }
    }
    await sql.query('insert into migraciones (archivo) values ($1)', [a]);
    console.log('  listo');
  }
  console.log('migraciones al día');
}

// parte por ';' respetando comillas y comentarios de linea
function partir(texto) {
  const out = []; let cur = ''; let i = 0;
  let enComilla = null, enComentario = false, enDolar = null;
  while (i < texto.length) {
    const c = texto[i], d = texto[i + 1];
    if (enComentario) { if (c === '\n') enComentario = false; cur += c; i++; continue; }
    if (enDolar) {
      if (texto.startsWith(enDolar, i)) { cur += enDolar; i += enDolar.length; enDolar = null; continue; }
      cur += c; i++; continue;
    }
    if (enComilla) {
      cur += c;
      if (c === enComilla) { if (d === enComilla) { cur += d; i += 2; continue; } enComilla = null; }
      i++; continue;
    }
    if (c === '-' && d === '-') { enComentario = true; cur += c; i++; continue; }
    if (c === "'" || c === '"') { enComilla = c; cur += c; i++; continue; }
    const dolar = /^\$[a-zA-Z_]*\$/.exec(texto.slice(i));
    if (dolar) { enDolar = dolar[0]; cur += enDolar; i += enDolar.length; continue; }
    if (c === ';') { if (cur.trim()) out.push(cur.trim()); cur = ''; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter((s) => s.replace(/--[^\n]*/g, '').trim().length > 0);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
