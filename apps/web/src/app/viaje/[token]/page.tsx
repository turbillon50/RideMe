'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapView } from '@/components/maps/MapView';
import { Logo } from '@/components/Logo';
import { MARCA } from '@/lib/marca';

const ESTADO: Record<string, string> = {
  accepted: 'El conductor va por el pasajero',
  driver_en_route: 'El conductor va por el pasajero',
  arrived: 'El conductor llegó al punto de recogida',
  in_progress: 'En camino al destino',
  completed: 'El viaje terminó',
  cancelled: 'El viaje se canceló',
  searching: 'Buscando conductor',
};

// Vista pública del viaje compartido. Se actualiza sola cada 8 segundos.
export default function ViajeCompartido({ params }: { params: { token: string } }) {
  const [v, setV] = useState<any>(null);
  const [error, setError] = useState('');
  const [hora, setHora] = useState('');

  useEffect(() => {
    let vivo = true;
    const cargar = async () => {
      try {
        const r = await fetch(`/api/viaje/${params.token}`, { cache: 'no-store' });
        const d = await r.json();
        if (!vivo) return;
        if (!r.ok) { setError(d.error || 'Este viaje ya no se comparte'); return; }
        setV(d.data); setError(''); setHora(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }));
      } catch { if (vivo) setError('Sin conexión'); }
    };
    cargar();
    const id = setInterval(cargar, 8000);
    return () => { vivo = false; clearInterval(id); };
  }, [params.token]);

  const origen = v?.origin_latitude ? { lat: Number(v.origin_latitude), lng: Number(v.origin_longitude) } : undefined;
  const destino = v?.destination_latitude ? { lat: Number(v.destination_latitude), lng: Number(v.destination_longitude) } : undefined;
  const auto = v?.driver_lat ? { lat: Number(v.driver_lat), lng: Number(v.driver_lng) } : undefined;

  return (
    <div style={{ minHeight: '100vh', background: '#000000', color: '#FFFFFF', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(env(safe-area-inset-top) + 14px) 18px 14px', borderBottom: '1px solid rgba(198,244,50,0.18)' }}>
        <Logo />
        <span style={{ fontSize: 12, color: '#C4CEBC' }}>Viaje compartido{hora ? ` · ${hora}` : ''}</span>
      </header>

      {error ? (
        <div style={{ padding: 32, textAlign: 'center' }}>
          <p style={{ fontSize: 18, fontWeight: 800, margin: '20px 0 8px' }}>{error}</p>
          <p style={{ color: '#C4CEBC', fontSize: 14 }}>La liga deja de funcionar cuando el viaje termina o la persona deja de compartirlo.</p>
          <Link href="/" style={{ display: 'inline-block', marginTop: 20, color: '#C6F432' }}>Conoce {MARCA.app}</Link>
        </div>
      ) : !v ? (
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: '#C4CEBC' }}>Cargando viaje…</div>
      ) : (
        <>
          <div style={{ height: '52vh', position: 'relative' }}>
            <MapView center={auto ?? origen} driverLocation={auto} origin={origen} destination={destino} className="w-full h-full" />
          </div>
          <div style={{ padding: '16px 18px', display: 'grid', gap: 12, maxWidth: 560, width: '100%', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: v.activo ? '#C6F432' : '#C4CEBC' }} />
              <p style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{ESTADO[v.status] ?? v.status}</p>
            </div>
            {v.pasajero && <p style={{ margin: 0, color: '#C4CEBC', fontSize: 14 }}>{v.pasajero} te compartió su viaje.</p>}
            {v.conductor && (
              <div style={{ background: '#0A0A0A', border: '1px solid rgba(198,244,50,0.18)', borderRadius: 14, padding: 14, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 800 }}>{v.conductor}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: '#C4CEBC' }}>{[v.make, v.model, v.color].filter(Boolean).join(' · ')}</p>
                </div>
                {v.plate_number && <span style={{ alignSelf: 'center', padding: '4px 8px', borderRadius: 8, border: '1px solid rgba(198,244,50,0.25)', color: '#E4F53A', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>{v.plate_number}</span>}
              </div>
            )}
            <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
              <div><span style={{ color: '#C4CEBC' }}>Desde: </span>{v.origin_address}</div>
              <div><span style={{ color: '#C4CEBC' }}>Hacia: </span>{v.destination_address}</div>
            </div>
            <a href="tel:911" style={{ textAlign: 'center', padding: '12px 0', borderRadius: 12, border: '1px solid rgba(239,68,68,0.45)', color: '#ef4444', fontWeight: 800, textDecoration: 'none' }}>¿Algo no está bien? Llama al 911</a>
          </div>
        </>
      )}
    </div>
  );
}
