// Cuotas del conductor (Luis 7-dic-2026): $200 MXN por semana + $10 MXN por cada servicio captado por la app.
import { CUOTA_POR_SERVICIO, CUOTA_SEMANAL_CONDUCTOR } from './pricing';
import { avisarCuotaSemanal } from './correo-pagos';

type Sql = { query: (q: string, v?: any[]) => Promise<any> };

export function lunesDe(d = new Date()): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dia = (x.getUTCDay() + 6) % 7; // 0 = lunes
  x.setUTCDate(x.getUTCDate() - dia);
  return x.toISOString().slice(0, 10);
}

/** Cargo de la semana en curso; una sola vez por semana y solo a conductores aprobados. */
export async function asegurarCuotaSemanal(sql: Sql, driverId: string) {
  const semana = lunesDe();
  const nuevos = await sql.query(
    `INSERT INTO driver_cargos(driver_id, tipo, concepto, monto, semana)
     SELECT $1, 'semana', 'Cuota semanal (semana del ' || to_char($2::date, 'DD/MM/YYYY') || ')', $3, $2::date
     FROM drivers WHERE id=$1 AND is_approved=true
     ON CONFLICT DO NOTHING RETURNING id`,
    [driverId, semana, CUOTA_SEMANAL_CONDUCTOR]
  );
  if (Array.isArray(nuevos) && nuevos.length) await avisarCuotaSemanal(sql, driverId, semana, CUOTA_SEMANAL_CONDUCTOR);
}

/** $10 por servicio captado por la app, sin importar el monto del viaje. */
export async function cargarServicio(sql: Sql, driverId: string, rideId: string) {
  await sql.query(
    `INSERT INTO driver_cargos(driver_id, tipo, concepto, monto, ride_id)
     VALUES ($1, 'servicio', 'Servicio captado por la app', $2, $3)
     ON CONFLICT DO NOTHING`,
    [driverId, CUOTA_POR_SERVICIO, rideId]
  );
}

export async function estadoDeCuenta(sql: Sql, driverId: string) {
  const cargos = await sql.query(
    `SELECT id, tipo, concepto, monto, estado, created_at, pagado_at, ride_id, semana
     FROM driver_cargos WHERE driver_id=$1 ORDER BY created_at DESC LIMIT 200`, [driverId]);
  const [t] = await sql.query(
    `SELECT COALESCE(SUM(monto) FILTER (WHERE estado='pendiente'),0) AS saldo,
            COALESCE(SUM(monto) FILTER (WHERE estado='pagado'),0) AS pagado,
            COUNT(*) FILTER (WHERE tipo='servicio' AND created_at >= $2::date) AS servicios_semana
     FROM driver_cargos WHERE driver_id=$1`, [driverId, lunesDe()]);
  return { saldo: Number(t?.saldo ?? 0), pagado: Number(t?.pagado ?? 0), servicios_semana: Number(t?.servicios_semana ?? 0),
           cuota_semanal: CUOTA_SEMANAL_CONDUCTOR, cuota_servicio: CUOTA_POR_SERVICIO, cargos };
}
