'use client';

import { qrImage } from '@/lib/qr';
import Sheet from './Sheet';

const MESAS = [1, 2, 3, 4, 5, 6];

/** QR de cada mesa (como Configuración → QR en Zuorden), para escanear con el celular en la demo. */
export default function MesasQr({ onClose }: { onClose: () => void }) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return (
    <Sheet title="QR de mesas" onClose={onClose} wide>
      <p className="mb-4 text-sm text-neutral-400">Escanéalos con la cámara del celular para pedir como cliente, sin iniciar sesión.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {MESAS.map((n) => {
          const url = `${origin}/menu?mesa=${n}`;
          return (
            <a key={n} href={url} target="_blank" rel="noreferrer" className="rounded-xl bg-white p-2 text-center text-neutral-900">
              <img src={qrImage(url)} alt={`QR de la mesa ${n}`} className="w-full" />
              <span className="font-bold">Mesa {n}</span>
            </a>
          );
        })}
      </div>
    </Sheet>
  );
}
