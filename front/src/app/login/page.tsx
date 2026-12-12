'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import BasadoEnZuorden from '@/components/BasadoEnZuorden';
import { api, staffToken } from '@/lib/api';

/** Inicio de sesión de cocina: desde ahí se ven los pedidos y se cobra con CoDi. */
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (staffToken.get()) router.replace('/cocina');
  }, [router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const { token } = await api.login(email, password);
      staffToken.set(token);
      router.replace('/cocina');
    } catch (err) {
      toast.error((err as Error).message);
      setSending(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-5">
        <div className="space-y-2 text-center">
          <img src="/images/zuordenLOGOTEXT.webp" alt="Zuorden" className="logo-shadow mx-auto h-14 object-contain" />
          <h1 className="text-xl font-bold text-neutral-50">Cocina y cobro</h1>
          <p className="text-sm text-neutral-400">Inicia sesión para ver los pedidos de las mesas y cobrarlos con Pey (CoDi o tarjeta).</p>
        </div>

        <form onSubmit={submit} className="glass-card space-y-3 p-5">
          <label className="block">
            <span className="mb-1 block text-sm text-neutral-300">Correo</span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cocina@zuorden.demo"
              className="w-full rounded-xl border-2 border-surface-border bg-neutral-900 px-3 py-2.5 outline-none focus:border-primary"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-neutral-300">Contraseña</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border-2 border-surface-border bg-neutral-900 px-3 py-2.5 outline-none focus:border-primary"
            />
          </label>
          <button type="submit" disabled={sending} className="btn-primary w-full py-3">
            {sending ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <BasadoEnZuorden />
        <p className="text-center text-sm">
          <Link href="/" className="text-neutral-400 underline hover:text-neutral-200">
            ← Volver al inicio
          </Link>
        </p>
      </div>
    </main>
  );
}
