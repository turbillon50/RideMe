// Marca RideMe (Luis 7-dic-2026): cuadro lima con una ruta de A a B. Vulcano.
// Marca RideMe: el cuadro lima con la ruta A-B se quitó (Luis 9-dic-2026). Mientras se aprueba el logo
// definitivo (pieza de estudio, no dibujo), aquí no se pinta símbolo: solo queda el nombre escrito.
export function LogoMark(_: { size?: number; className?: string }) {
  return null;
}

export function Logo({ size = 30, className = '', tono = 'auto' }: { size?: number; className?: string; tono?: 'auto' | 'claro' | 'oscuro' }) {
  const color = tono === 'claro' ? '#0B1100' : tono === 'oscuro' ? '#FFFFFF' : 'var(--ink, #FFFFFF)';
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size * 0.68, letterSpacing: '-0.035em', lineHeight: 1, color }}>
        Ride<span style={{ color: '#B4E61A' }}>Me</span>
      </span>
    </span>
  );
}
