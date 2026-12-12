import MenuCliente from '@/components/MenuCliente';

/**
 * Menú del comensal: lo que se abre al escanear el QR de la mesa (/menu?mesa=5),
 * sin iniciar sesión, como /clientesCompra en Zuorden. Sin `mesa` es "para llevar".
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ mesa?: string | string[] }> }) {
  const { mesa } = await searchParams;
  const valid = typeof mesa === 'string' && /^[0-9A-Za-z-]{1,10}$/.test(mesa) ? mesa : null;
  return <MenuCliente mesa={valid} />;
}
