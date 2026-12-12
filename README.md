# Zuorden × Pey: cobro CoDi en la mesa

Demo para el **Hackatón México** (SpaceXAI · Pey · AIBM), en la ruta *negocios que cobran y entregan*.

El comensal escanea el QR de su mesa, pide desde el menú y la orden aparece en el tablero de cocina. La orden se cobra con **CoDi a través de la API de Pey**: una solicitud de cobro llega al celular del cliente, o se muestra un QR CoDi en la pantalla de cocina. Cuando Pey confirma el pago, la orden pasa sola a **Pagado** en cocina y en el celular del cliente, y se genera el ticket.

**Pago → acción → resultado visible:** cobro CoDi real → Pey confirma → la orden cambia a pagada en vivo y sale el ticket.

---

## Qué existía y qué se construyó en el hackatón

Esta demo se basa en **[Zuorden](https://zuorden.com)**, un punto de venta para restaurantes del mismo autor.

## Qué existía y qué se construyó

###  Ya existía en Zuorden (antes del hackatón)

- Menú por QR de mesa, carrito y seguimiento del pedido
- Tablero de cocina en tiempo real (pendiente → en proceso → listo)
- Ticket de la orden
- Catálogo de productos en Supabase

### Construido durante el hackatón (14 nov – 15 dic 2026)

**Cobro CoDi con la API de Pey**
- Push al celular del cliente: `POST /codi/pn`
- QR de cobro en pantalla: `POST /codi/qr`
- Link de pago de Pey para pagar con tarjeta, sin CoDi: `POST /payment-link/create`

**Confirmación automática del pago**
- Consulta de estado cada 3 s: `GET /transaction/{id}`, `GET /transaction/codi/qr/{id}` y `GET /payment-link/{id}`
- La orden cambia sola a **pagada** cuando Pey confirma el cobro

**Ticket con datos del cobro**
- Incluye el folio CoDi y el ID de transacción de Pey

**Soporte para la demo**
- Tabla `pey_orders` para ligar órdenes con transacciones
- Sesión de cocina para la demo
- Tope de monto para pruebas

Este repositorio es nuevo. Del código de Zuorden se reutilizaron el diseño (paleta, tipografía, logos), el helper de QR y versiones recortadas del menú, el carrito, el tablero y la tarjeta de orden. Los productos se leen de la base real de Zuorden. **Toda la integración con CoDi y Pey es nueva.**

---

## Arquitectura

```
 Celular del comensal              Pantalla de cocina
 (pide con el QR de mesa)          (requiere sesión)
          │                                │
          └──────────────┬─────────────────┘
                         │
              Frontend (Next.js · Vercel)
                         │  HTTPS + tiempo real
                         ▼
              Backend (NestJS · Railway)
   ┌─────────────────────────────────────────────┐
   │ Pedidos      calcula precios en el servidor │
   │ Cobros       crea el cobro CoDi (push o QR) │──► API de Pey
   │ Monitor      revisa el pago cada 3 s        │
   │ Tiempo real  avisa a cocina y al comensal   │
   └─────────────────────────────────────────────┘
                         │
                         ▼
              Base de datos (Postgres)
              · lee el menú y precios del negocio
              · guarda la relación orden ↔ cobro
```

**Flujo del cobro:** el comensal pide → la cocina cobra con CoDi → Pey confirma el pago → la orden pasa a *pagada* y la pantalla se actualiza sola.

- **La API key de Pey solo vive en el backend.** El front nunca la ve.
- **El monto siempre sale de la base.** El navegador manda qué productos y cuántos, nunca precios.
- **Tope de seguridad** (`PEY_MAX_AMOUNT`): el backend no cobra órdenes que pasen de ese monto, para proteger la cuenta de prueba (esos pagos no se devuelven).
- **`synchronize` de TypeORM fijo en `false`**: las entidades de Zuorden están recortadas y apuntan a tablas de producción.

### Flujo de cobro

1. `POST /api/orders/:id/pago` con `{ method: 'push', phone }`, `{ method: 'qr' }` o `{ method: 'link' }`.
2. El backend llama a Pey (`/codi/pn`, `/codi/qr` o `/payment-link/create`), guarda el id del cobro y deja la orden en `waiting`.
3. `PeyPoller` consulta cada 3 s: `GET /transaction/{id}` (push), `GET /transaction/codi/qr/{id}` (QR) o `GET /payment-link/{id}` (link).
4. Si el resultado es `PAID`, la orden pasa a `paid` con un `UPDATE … WHERE payment_status='waiting'` (sin avisos dobles) y se emite `orderUpdated` a cocina y al comensal.
5. Si no se paga antes de expirar (6 min para el push, 10 min para el QR, 30 min para el link), pasa a `expired` y se puede reintentar.

El push y el QR necesitan que quien paga tenga **CoDi activado en la app de su banco**. El link de pago no: se paga con tarjeta de débito o crédito en la página de Pey.

---

## Correrlo en local

Requisitos: **Node 22+** y **pnpm 11** .

1. Corre en el SQL editor de Supabase, en orden y una sola vez: [back/sql/001_pey_orders.sql](back/sql/001_pey_orders.sql), [back/sql/002_pey_link.sql](back/sql/002_pey_link.sql) y [back/sql/003_cancelar.sql](back/sql/003_cancelar.sql).
2. Llena en `back/.env` las variables `BUSINESS_ID` y `PEY_API_KEY`.
3. Arranca los dos proyectos:

```bash
# Terminal 1 — API en http://localhost:4001/api
cd back
pnpm install
pnpm start:dev

# Terminal 2 — App en http://localhost:7001
cd front
pnpm install
pnpm dev
```

- Inicio (elegir comensal o staff): <http://localhost:7001>
- Menú del comensal: <http://localhost:7001/menu?mesa=1>
- Cocina: <http://localhost:7001/login> (credenciales en `back/.env`: `STAFF_EMAIL` y `STAFF_PASSWORD`)

Se usan los puertos 4001 y 7001 para no chocar con Zuorden local (3001 y 6001).

---

## Despliegue (un repo, dos servicios)

| Servicio | Plataforma | Root Directory | Build / Start |
|---|---|---|---|
| `back/` | Railway | `back` | `railway.json`: `pnpm run build` → `node dist/main.js`, health check `/health` |
| `front/` | Vercel | `front` | Next.js detectado automáticamente |

### Variables de entorno

No hay `.env.example`. Los `.env` locales no se suben a git, y en cada plataforma las variables se capturan en su panel.

**Railway (`back/`)**

| Variable | Qué es |
|---|---|
| `DATABASE_URL` | Postgres de Supabase (la misma base de Zuorden) |
| `BUSINESS_ID` | id del negocio en `businesses` cuyos productos se muestran |
| `PEY_API_URL` | `https://api.pey.mx` |
| `PEY_API_KEY` | API key de Pey (solo en el servidor) |
| `PEY_BANK_ACCOUNT_ID` | Opcional: cuenta destino en Pey (ULID). Vacío = la de la API key |
| `PEY_MAX_AMOUNT` | Tope por cobro en MXN (`1` mientras se usa la cuenta de prueba) |
| `JWT_SECRET` | Secreto de la sesión de cocina |
| `STAFF_EMAIL` / `STAFF_PASSWORD` | Credenciales de cocina para los jueces |
| `CORS_ORIGIN` | URL de Vercel (acepta varias, separadas por coma) |
| `FRONT_URL` | URL de Vercel: a dónde regresa Pey después del link de pago (debe ser https) |
| `NODE_ENV` | `production` |

`PORT` la pone Railway.

**Vercel (`front/`)**

| Variable | Qué es |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<tu-app>.up.railway.app/api` |
| `NEXT_PUBLIC_WS_URL` | `https://<tu-app>.up.railway.app` |

---

## Estructura

```
back/
  sql/001_pey_orders.sql       tabla nueva
  sql/002_pey_link.sql         link de pago (tarjeta)
  sql/003_cancelar.sql         pedidos cancelados
  src/pey/pey.service.ts       cliente de la API de Pey            (nuevo)
  src/pey/pey.poller.ts        revisa los cobros cada 3 s          (nuevo)
  src/orders/                  pedidos, cobro y tiempo real
  src/entities/                tablas de Zuorden (solo lectura) + pey_orders
  src/auth/                    sesión de cocina
front/
  src/app/page.tsx             inicio: comensal o staff
  src/app/menu/page.tsx        menú del comensal (/menu?mesa=N)
  src/app/cocina/page.tsx      tablero + cobro con Pey
  src/components/CobroCodi.tsx push / QR / tarjeta / espera / ticket (nuevo)
```

Zuorden © 2026 · Desarrollado por [Makitreal Devs](https://makitrealdevs.com)
