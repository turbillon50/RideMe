// Marca RideMe (Luis 7-dic-2026): cuadro lima con una ruta de A a B. Vulcano.
export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="rm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E2FF6B" />
          <stop offset="1" stopColor="#B4E61A" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill="url(#rm-g)" />
      <rect x="0.5" y="0.5" width="47" height="47" rx="12.5" fill="none" stroke="rgba(255,255,255,.45)" />
      <path d="M14.5 33.5C14.5 25 33.5 27.5 33.5 17" fill="none" stroke="#0B1100" strokeWidth="4.2" strokeLinecap="round" />
      <circle cx="14.5" cy="33.5" r="3.6" fill="#0B1100" />
      <circle cx="33.5" cy="15" r="5.6" fill="none" stroke="#0B1100" strokeWidth="3.2" />
      <circle cx="33.5" cy="15" r="1.7" fill="#0B1100" />
    </svg>
  );
}

export function Logo({ size = 30, className = '', tono = 'auto' }: { size?: number; className?: string; tono?: 'auto' | 'claro' | 'oscuro' }) {
  const color = tono === 'claro' ? '#0B1100' : tono === 'oscuro' ? '#F6F9F2' : 'var(--ink, #F6F9F2)';
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size * 0.68, letterSpacing: '-0.035em', lineHeight: 1, color }}>
        Ride<span style={{ color: '#B4E61A' }}>Me</span>
      </span>
    </span>
  );
}
