const { neon } = require('@neondatabase/serverless');

let _sql = null;
function sql() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('falta DATABASE_URL');
    _sql = neon(url);
  }
  return _sql;
}

// q('select * from x where id = $1', [id]) -> filas
async function q(texto, params = []) {
  return await sql().query(texto, params);
}

async function uno(texto, params = []) {
  const filas = await q(texto, params);
  return filas[0] || null;
}

module.exports = { q, uno, sql };
