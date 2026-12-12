/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Mismas cabeceras básicas que Zuorden.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // CSP sin nonces (guía de Next): bloquea iframes ajenos, <base> y <object>
          // inyectados y formularios hacia otros sitios. No limita scripts ni
          // conexiones, para no romper el socket ni las imágenes del menú.
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        ],
      },
    ];
  },
  images: { unoptimized: true },
};

module.exports = nextConfig;
