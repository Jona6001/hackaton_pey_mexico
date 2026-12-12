'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

/** Hoja inferior en celular, modal centrado en pantallas grandes. Cierra con Esc o tocando fuera. */
export default function Sheet({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[92dvh] w-full overflow-y-auto ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-t-2xl border-2 border-surface-border bg-surface p-5 sm:rounded-2xl`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-neutral-50">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1 text-neutral-400 hover:text-neutral-50">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
