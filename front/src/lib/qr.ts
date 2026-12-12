// Copiado de Zuorden (frontend/src/lib/qr.ts).
import qrcode from 'qrcode-generator';

/** QR armado aquí mismo: la URL (con la llave de cada mesa) no sale a ningún servicio externo. */
function build(data: string) {
  const qr = qrcode(0, 'M');
  qr.addData(data);
  qr.make();
  return qr;
}

/** QR como imagen (SVG, nítido a cualquier tamaño) para un <img>, también en la hoja de impresión. */
export function qrImage(data: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(build(data).createSvgTag({ cellSize: 4, margin: 16, scalable: true }))}`;
}

/** Descarga el QR como PNG (~1000 px, con su margen blanco) para imprimirlo o mandarlo. */
export function downloadQr(data: string, filename: string) {
  const qr = build(data);
  const count = qr.getModuleCount();
  const margin = 4;
  const cell = Math.max(4, Math.floor(1000 / (count + margin * 2)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cell * (count + margin * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    }
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(href);
  }, 'image/png');
}
