'use client';
// Alta del dispositivo para avisos push. Devuelve el estado final del permiso.
function b64(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
export const pushSoportado = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function activarAvisos(): Promise<'granted' | 'denied' | 'default' | 'no-soportado' | 'error'> {
  if (!pushSoportado()) return 'no-soportado';
  try {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') return permiso;
    const reg = await navigator.serviceWorker.ready;
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key) return 'error';
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
    return r.ok ? 'granted' : 'error';
  } catch { return 'error'; }
}
