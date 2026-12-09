// Foto de perfil (Luis 9-dic-2026): cualquier foto del cel (cámara o galería, HEIC o JPG de 8 MB)
// se recorta cuadrada y se baja a 512 px en el propio teléfono antes de subirla.
export async function fotoCuadrada(file: File, lado = 512): Promise<{ blob: Blob; dataUrl: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No pude abrir esa foto. Prueba con otra.'));
      i.src = url;
    });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const g = c.getContext('2d');
    if (!g) throw new Error('Tu navegador no deja editar la foto.');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, lado, lado);
    const blob = await new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No pude guardar la foto.'))), 'image/jpeg', 0.86));
    return { blob, dataUrl: c.toDataURL('image/jpeg', 0.86) };
  } finally { URL.revokeObjectURL(url); }
}
