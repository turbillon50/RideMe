"use client";
// Google Maps cuando hay llave (lugares con reseñas, 3D, tu radio); Mapbox como respaldo.
import { MapViewGoogle } from './MapViewGoogle';
import { MapViewMapbox } from './MapViewMapbox';
import type { MapViewProps } from './tipos';

export function MapView(props: MapViewProps) {
  return process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ? <MapViewGoogle {...props} /> : <MapViewMapbox {...props} />;
}
