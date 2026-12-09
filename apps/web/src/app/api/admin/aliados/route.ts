import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { buscarCatalogo, esquema, recomendarIA } from '@/lib/viator';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET ?lat&lng&radio&q => busca en el catálogo de Viator (nada se publica).
// GET sin lat => lista lo curado.
export async function GET(req: NextRequest) {
  const no = await requireAdmin(); if (no) return no;
  const u = req.nextUrl.searchParams;
  const sql = await esquema();
  const curados = (await sql`SELECT * FROM aliados_experiencias ORDER BY activo DESC, orden ASC, creado DESC`) as any[];
  if (!u.get('lat')) return NextResponse.json({ curados });
  const lat = Number(u.get('lat')), lng = Number(u.get('lng')), radio = Math.min(Math.max(Number(u.get('radio')) || 30, 1), 300);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return NextResponse.json({ error: 'Ubicación inválida' }, { status: 400 });
  try {
    const desde = u.get('desde') || undefined, hasta = u.get('hasta') || undefined;
    const r = await buscarCatalogo({ lat, lng }, radio, String(u.get('q') || '').slice(0, 80), { desde, hasta });
    let sugeridas: { codigo: string; motivo: string }[] = [];
    if (u.get('ia') === '1') sugeridas = await recomendarIA(r.tours, `Zona: ${r.destinos.map((d) => d.nombre).join(', ')}. Radio ${radio} km.${desde ? ` Fechas: ${desde} a ${hasta || desde}.` : ''}${u.get('q') ? ` Busca: ${u.get('q')}.` : ''}`).catch(() => []);
    return NextResponse.json({ ...r, curados, sugeridas });
  } catch (e: any) { return NextResponse.json({ error: e?.message || 'Viator no respondió' }, { status: 502 }); }
}

// POST {tour} agrega · PATCH {codigo, activo?, orden?} · DELETE ?codigo
export async function POST(req: NextRequest) {
  const no = await requireAdmin(); if (no) return no;
  const t: any = await req.json().catch(() => null);
  if (!t?.codigo || !t?.url || !t?.titulo || !/^https:\/\/www\.viator\.com\//.test(t.url)) return NextResponse.json({ error: 'Experiencia inválida' }, { status: 400 });
  const sql = await esquema();
  await sql`INSERT INTO aliados_experiencias (codigo, titulo, precio, calificacion, resenas, duracion, foto, url, destino, lat, lng)
    VALUES (${t.codigo}, ${String(t.titulo).slice(0, 140)}, ${t.precio ?? null}, ${t.calificacion ?? null}, ${t.resenas ?? null}, ${t.duracion ?? null},
      ${t.foto ?? null}, ${t.url}, ${t.destino ?? null}, ${t.lat ?? null}, ${t.lng ?? null})
    ON CONFLICT (codigo) DO UPDATE SET activo = true, precio = EXCLUDED.precio, calificacion = EXCLUDED.calificacion, resenas = EXCLUDED.resenas, foto = EXCLUDED.foto`;
  return NextResponse.json({ ok: true });
}
export async function PATCH(req: NextRequest) {
  const no = await requireAdmin(); if (no) return no;
  const b: any = await req.json().catch(() => null);
  if (!b?.codigo) return NextResponse.json({ error: 'Falta código' }, { status: 400 });
  const sql = await esquema();
  if (typeof b.activo === 'boolean') await sql`UPDATE aliados_experiencias SET activo = ${b.activo} WHERE codigo = ${b.codigo}`;
  if (Number.isFinite(b.orden)) await sql`UPDATE aliados_experiencias SET orden = ${Math.round(b.orden)} WHERE codigo = ${b.codigo}`;
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: NextRequest) {
  const no = await requireAdmin(); if (no) return no;
  const codigo = req.nextUrl.searchParams.get('codigo');
  if (!codigo) return NextResponse.json({ error: 'Falta código' }, { status: 400 });
  const sql = await esquema();
  await sql`DELETE FROM aliados_experiencias WHERE codigo = ${codigo}`;
  return NextResponse.json({ ok: true });
}
