import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChefHat, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import BasadoEnZuorden from '@/components/BasadoEnZuorden';

const MESAS = ['1', '2', '3', '4', '5', '6'];

/**
 * Inicio: elegir cómo entrar. Comensal → menú de su mesa (sin sesión).
 * Staff → cocina y caja (con sesión). Los QR viejos (/?mesa=N) van directo al menú.
 */
export default async function Inicio({ searchParams }: { searchParams: Promise<{ mesa?: string | string[] }> }) {
  const { mesa } = await searchParams;
  if (typeof mesa === 'string' && /^[0-9A-Za-z-]{1,10}$/.test(mesa)) redirect(`/menu?mesa=${mesa}`);

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center gap-6 p-4 py-10">
      <header className="space-y-3 text-center">
        <img src="/images/zuordenLOGOTEXT.webp" alt="Zuorden" className="logo-shadow mx-auto h-16 object-contain" />
        <h1 className="text-2xl font-bold text-neutral-50 sm:text-3xl">
          Pide desde tu mesa y paga con <span className="text-secondary">CoDi</span> vía Pey
        </h1>
        <p className="text-neutral-400">¿Cómo quieres entrar?</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Comensal */}
        <section className="glass-card flex flex-col gap-4 p-5" aria-labelledby="comensal">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary-light">
              <UtensilsCrossed size={24} aria-hidden />
            </span>
            <div>
              <h2 id="comensal" className="text-lg font-bold text-neutral-50">
                Soy comensal
              </h2>
              <p className="text-sm text-neutral-400">Sin iniciar sesión, como al escanear el QR de la mesa.</p>
            </div>
          </div>
          <p className="text-sm font-semibold text-neutral-300">Elige tu mesa:</p>
          <div className="grid grid-cols-3 gap-2">
            {MESAS.map((m) => (
              <Link key={m} href={`/menu?mesa=${m}`} className="btn-outline py-3 text-center">
                Mesa {m}
              </Link>
            ))}
          </div>
          <Link href="/menu" className="btn-primary mt-auto flex items-center justify-center gap-2 py-3">
            <ShoppingBag size={18} aria-hidden /> Para llevar
          </Link>
        </section>

        {/* Staff */}
        <section className="glass-card flex flex-col gap-4 p-5" aria-labelledby="staff">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/15 text-secondary">
              <ChefHat size={24} aria-hidden />
            </span>
            <div>
              <h2 id="staff" className="text-lg font-bold text-neutral-50">
                Soy staff
              </h2>
              <p className="text-sm text-neutral-400">Cocina y caja, con usuario y contraseña.</p>
            </div>
          </div>
          <ul className="space-y-1.5 text-sm text-neutral-300">
            <li>• Ve los pedidos de las mesas en vivo.</li>
            <li>• Cóbralos con CoDi (push al celular o QR) o con tarjeta (link de Pey).</li>
            <li>• Imprime el ticket con el folio del pago.</li>
            <li>• Muestra los QR de las mesas para pedir desde el celular.</li>
          </ul>
          <Link href="/login" className="mt-auto flex items-center justify-center gap-2 rounded-xl border-2 border-strong bg-secondary py-3 font-semibold text-white transition-colors hover:bg-secondary-dark">
            <ChefHat size={18} aria-hidden /> Entrar como staff
          </Link>
        </section>
      </div>

      <BasadoEnZuorden />
    </main>
  );
}
