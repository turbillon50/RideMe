import type { LngLat } from '@/lib/mapbox';

export interface Driver { id: string; latitude: number; longitude: number; heading?: number }
export interface MapViewProps {
  center?: LngLat;
  zoom?: number;
  drivers?: Driver[];
  userLocation?: LngLat;
  driverLocation?: LngLat;
  origin?: LngLat;
  destination?: LngLat;
  className?: string;
  showGpsButton?: boolean;
  onRuta?: (r: { km: number; min: number } | null) => void;
  /** El origen es el propio auto (vista del conductor): no se pinta el pin A encima del coche. */
  desdeAuto?: boolean;
  /** Dónde va el botón de GPS y cuánto tapa la hoja de abajo (para encuadrar la ruta). */
  gpsArriba?: boolean;
  tapaAbajo?: number;
}

