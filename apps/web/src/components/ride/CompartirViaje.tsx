'use client';
import { useEffect, useState } from 'react';
import { haptic } from '@/lib/haptics';
import { MARCA } from '@/lib/marca';

/** Compartir el viaje en vivo: genera una liga pública (sin teléfonos ni correos) y la manda por WhatsApp o el menú del celular. */
export function CompartirViaje({ rideId }: { rideId: string }) {
  const [url, setUrl] = useState('');
  const [estado, setEstado] = useState<'' | 'cargando' | 'copiado' | 'error'>('');
  const [contacto, setContacto] = useState<{ nombre?: string; tel?: string }>({});

  useEffect(() => {
    fetch('/api/user/profile').then(r => r.json()).then(d => {
      if (d?.user) setContacto({ nombre: d.user.contacto_confianza_nombre, tel: d.user.contacto_confianza_telefono });
    }).catch(() => {});
  }, []);

  const liga = async () => {
    if (url) return url;
    setEstado('cargando');
    const d = await fetch(`/api/rides/${rideId}/compartir`, { method: 'POST' }).then(r => r.json()).catch(() => null);
    if (!d?.ok) { setEstado('error'); return ''; }
    const u = `${window.location.origin}${d.path}`; setUrl(u); setEstado(''); return u;
  };
  const texto = (u: string) => `Voy en un viaje de ${MARCA.app}. Síguelo en vivo aquí: ${u}`;

  const compartir = async () => {
    const u = await liga(); if (!u) return;
    if (navigator.share) { try { await navigator.share({ title: `Mi viaje en ${MARCA.app}`, text: texto(u), url: u }); haptic('exito'); return; } catch { return; } }
    try { await navigator.clipboard.writeText(texto(u)); setEstado('copiado'); haptic('exito'); } catch { setEstado('error'); }
  };
  const aContacto = async () => {
    const u = await liga(); if (!u || !contacto.tel) return;
    const num = contacto.tel.replace(/\D/g, '');
    window.open(`https://wa.me/${num.length === 10 ? '52' + num : num}?text=${encodeURIComponent(texto(u))}`, '_blank');
  };

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={compartir} disabled={estado === 'cargando'} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 0', borderRadius: 12, border: '1px solid rgba(198,244,50,0.35)', background: 'rgba(198,244,50,0.08)', color: '#C6F432', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.6" y1="13.5" x2="15.4" y2="17.5" /><line x1="15.4" y1="6.5" x2="8.6" y2="10.5" /></svg>
          {estado === 'cargando' ? 'Generando liga…' : estado === 'copiado' ? 'Liga copiada' : 'Compartir mi viaje'}
        </button>
        {contacto.tel && (
          <button onClick={aContacto} style={{ flex: 1, padding: '12px 0', borderRadius: 12, border: '1px solid rgba(198,244,50,0.2)', background: 'transparent', color: '#FFFFFF', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
            Avisar a {contacto.nombre?.split(' ')[0] || 'mi contacto'}
          </button>
        )}
      </div>
      {estado === 'error' && <p style={{ margin: 0, color: '#ef4444', fontSize: 12 }}>No se pudo generar la liga. Intenta de nuevo.</p>}
      <p style={{ margin: 0, color: '#C4CEBC', fontSize: 11 }}>Quien reciba la liga ve tu viaje y el auto en vivo, sin tus teléfonos. Deja de funcionar al terminar.</p>
    </div>
  );
}
