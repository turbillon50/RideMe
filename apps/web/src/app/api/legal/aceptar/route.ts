import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';
import { LEGAL_VERSION } from '@/lib/marca';

export const dynamic = 'force-dynamic';
const DOCS = ['terminos', 'privacidad', 'conductor'];

// Registra la aceptación de términos y aviso de privacidad (versión, fecha, IP y dispositivo).
export async function POST(req: NextRequest) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const body = await req.json().catch(() => ({} as any));
  const docs: string[] = (body.documentos || []).filter((d: string) => DOCS.includes(d));
  if (!docs.length) return NextResponse.json({ error: 'Nada que aceptar' }, { status: 400 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || null;
  const ua = (req.headers.get('user-agent') || '').slice(0, 300);
  const sql = getDb();
  for (const d of docs)
    await sql.query(`INSERT INTO legal_aceptaciones(user_id, documento, version, ip, user_agent) VALUES ($1,$2,$3,$4,$5)
                     ON CONFLICT (user_id, documento, version) DO NOTHING`, [u.id, d, LEGAL_VERSION, ip, ua]);
  if (body.completarOnboarding) await sql.query(`UPDATE users SET onboarding_completado_at=COALESCE(onboarding_completado_at,NOW()) WHERE id=$1`, [u.id]);
  return NextResponse.json({ ok: true, version: LEGAL_VERSION });
}

export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ ok: true, aceptado: false });
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ ok: true, aceptado: false });
  const rows = await getDb().query(`SELECT documento FROM legal_aceptaciones WHERE user_id=$1 AND version=$2`, [u.id, LEGAL_VERSION]) as any[];
  const ds = rows.map((r: any) => r.documento);
  return NextResponse.json({ ok: true, version: LEGAL_VERSION, documentos: ds, aceptado: ds.includes('terminos') && ds.includes('privacidad') });
}
