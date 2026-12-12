# Zuorden × Pey: cobro CoDi en la mesa

Demo para el **Hackatón México** (SpaceXAI · Pey · AIBM), en la ruta *negocios que cobran y entregan*.

El comensal escanea el QR de su mesa, pide desde el menú y la orden aparece en el tablero de cocina. La orden se cobra con **CoDi a través de la API de Pey**: una solicitud de cobro llega al celular del cliente, o se muestra un QR CoDi en la pantalla de cocina. Cuando Pey confirma el pago, la orden pasa sola a **Pagado** en cocina y en el celular del cliente, y se genera el ticket.

**Pago → acción → resultado visible:** cobro CoDi real → Pey confirma → la orden cambia a pagada en vivo y sale el ticket.

---

## Qué existía y qué se construyó en el hackatón

Esta demo se basa en **[Zuorden](https://zuorden.com)**, un punto de venta para restaurantes del mismo autor.

### Ya existía en Zuorden (antes del hackatón)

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

## Probarlo en tu computadora

Requisitos: **Node 22+**, **pnpm 11** y un Postgres (con Docker es un comando).

No necesitas acceso a la base de Zuorden ni una API key de Pey: el repo trae una base de demo ("Taquería Demo", productos de $0.01) y un `.env` de prueba con el usuario de cocina.

1. **Base de demo:**
   ```bash
   docker compose up -d
   ```
   Sin Docker: crea un proyecto gratis en Supabase, pega [back/sql/demo-local.sql](back/sql/demo-local.sql) en su SQL editor y pon su cadena de conexión en `DATABASE_URL`. El script se niega a correr en una base que ya tenga datos.
2. **Variables de prueba:**
   ```bash
   cp back/.env.example back/.env
   ```
   El front no necesita `.env` en local ([front/.env.example](front/.env.example) muestra sus dos variables).
3. **Arranca los dos proyectos:**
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
- Cocina: <http://localhost:7001/login>

**Usuario de cocina:** `cocina@zuorden.demo` · contraseña `Pey-4a55ea-3873`

Sin API key de Pey todo funciona (menú, pedidos, cocina, cancelar) menos cobrar: los cobros muestran el aviso "Falta PEY_API_KEY". Para ver cobros CoDi reales, usa la app desplegada o pon tu propia API key de Pey en `PEY_API_KEY` 

---

## Seguridad


- **Precios y total salen de la base.** El backend rechaza cualquier campo extra, como un precio o un total enviado por el navegador.
- **Cocina requiere sesión** (JWT de 12 h) en la API y en el tiempo real. Un token falso, vencido o sin firma recibe 401, y al vencer el token, la pantalla de cocina deja de recibir pedidos.
- El comensal solo ve **su** pedido, por un id imposible de adivinar. Del celular solo se guardan los últimos 4 dígitos.
- **Límites:** 5 intentos de login por minuto, 10 pedidos y 5 cobros por minuto por IP, y 3 cobros push por celular cada 10 minutos (para que nadie mande cobros a números ajenos). Ningún cobro pasa de `PEY_MAX_AMOUNT`.
- En producción el backend no arranca sin `PEY_API_KEY`, `CORS_ORIGIN`, un `JWT_SECRET` de 32+ caracteres y una contraseña de cocina de 10+.
- El front manda cabeceras contra *clickjacking* e inyección de `<base>`/`<object>`, y los QR se generan en el navegador, sin servicios externos.

---

Zuorden © 2026 · Desarrollado por [Makitreal Devs](https://makitrealdevs.com)
