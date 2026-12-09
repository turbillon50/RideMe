import Link from 'next/link';
import { MARCA, LEGAL_FECHA, LEGAL_VERSION } from '@/lib/marca';

export function Documento({ titulo, intro, secciones }: { titulo: string; intro: string; secciones: { t: string; p: (string | string[])[] }[] }) {
  return (
    <main className="mx-auto max-w-2xl px-5 pb-24 text-[var(--ink)]" style={{ paddingTop: "calc(env(safe-area-inset-top) + 14px)" }}>
      <Link href="/" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/10 px-4 text-sm font-semibold text-[var(--ink)]">← {MARCA.app}</Link>
      <h1 className="mt-6 font-display text-3xl font-bold leading-tight sm:text-4xl">{titulo}</h1>
      <p className="mt-2 text-xs uppercase tracking-[0.14em] text-[var(--muted)]">Última actualización: {LEGAL_FECHA} · versión {LEGAL_VERSION}</p>
      <p className="mt-6 leading-relaxed text-[var(--muted)]">{intro}</p>
      <nav className="mt-8 rounded-2xl border border-[var(--line,rgba(198,244,50,0.18))] p-4 text-sm">
        <p className="mb-2 font-semibold">Contenido</p>
        <ol className="grid gap-1 text-[var(--muted)]">
          {secciones.map((s, i) => <li key={i}><a href={`#s${i + 1}`} className="hover:underline">{i + 1}. {s.t}</a></li>)}
        </ol>
      </nav>
      {secciones.map((s, i) => (
        <section key={i} id={`s${i + 1}`} className="mt-10 scroll-mt-6">
          <h2 className="font-display text-xl font-bold">{i + 1}. {s.t}</h2>
          {s.p.map((x, j) => Array.isArray(x)
            ? <ul key={j} className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-[var(--muted)]">{x.map((li, k) => <li key={k}>{li}</li>)}</ul>
            : <p key={j} className="mt-3 leading-relaxed text-[var(--muted)]">{x}</p>)}
        </section>
      ))}
      <footer className="mt-14 border-t border-[var(--line,rgba(198,244,50,0.18))] pt-6 text-sm text-[var(--muted)]">
        <p>{MARCA.operador} · {MARCA.domicilio}</p>
        <p className="mt-1">Dudas: {MARCA.correoSoporte} · Datos personales: {MARCA.correoPrivacidad}</p>
        <p className="mt-3 flex flex-wrap gap-4"><Link href="/terminos" className="underline">Términos y condiciones</Link><Link href="/privacidad" className="underline">Aviso de privacidad</Link><Link href="/eliminar-cuenta" className="underline">Eliminar mi cuenta</Link></p>
      </footer>
    </main>
  );
}
