# Zuorden × Pey: cobro CoDi en la mesa

Demo para el **Hackatón México** (SpaceXAI · Pey · AIBM), en la ruta *negocios que cobran y entregan*.

El comensal escanea el QR de su mesa, pide desde el menú y la orden aparece en el tablero de cocina. La orden se cobra con **CoDi a través de la API de Pey**: llega una solicitud de cobro al celular del cliente o se muestra un QR CoDi en la pantalla de cocina. Cuando Pey confirma el pago, la orden cambia sola a **Pagado** en la cocina y en el celular del cliente, y se genera el ticket.

**Pago → acción → resultado visible:** cobro CoDi real → Pey confirma → la orden pasa a pagada en vivo y sale el ticket.

---

## Qué existía y qué se construyó en el hackatón

Esta demo parte de **[Zuorden](https://zuorden.com)**, un punto de venta para restaurantes que ya existía antes del hackatón.

### Ya existía (antes del hackatón)

- Menú por QR de mesa, carrito y seguimiento del pedido
- Tablero de cocina en tiempo real (pendiente → en proceso → listo)
- Ticket de la orden
- Catálogo de productos

### Construido durante el hackatón (14 nov – 15 dic 2026)

**Cobro con la API de Pey**
- Push CoDi al celular del cliente: `POST /codi/pn`
- QR CoDi en pantalla: `POST /codi/qr`
- Link de pago para pagar con tarjeta, sin CoDi: `POST /payment-link/create`

**Confirmación automática del pago**
- Consulta del estado cada 3 s: `GET /transaction/{id}`, `GET /transaction/codi/qr/{id}` y `GET /payment-link/{id}`
- La orden pasa sola a **pagada** cuando Pey confirma el cobro

**Ticket con datos del cobro**
- Incluye el folio CoDi y el ID de transacción de Pey

**Soporte para la demo**
- Registro que liga cada orden con su cobro en Pey
- Sesión de cocina
- Tope de monto para pruebas

El repositorio es nuevo. De Zuorden se reutilizaron el diseño (paleta, tipografía y logos), el generador de QR y versiones reducidas del menú, el carrito, el tablero y la tarjeta de orden. **Toda la integración con CoDi y Pey es nueva.**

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

### Flujo de cobro

1. En cocina se elige cómo cobrar: **push** al celular, **QR** en pantalla o **link** de pago.
2. El backend crea el cobro en Pey, guarda su id y deja la orden en espera de pago.
3. Cada 3 s el backend consulta a Pey el estado del cobro.
4. Cuando Pey responde `PAID`, la orden cambia a **pagada** (una sola vez, sin avisos duplicados) y la cocina y el comensal lo ven en vivo.
5. Si el cobro vence sin pagarse (6 min el push, 10 min el QR, 30 min el link), la orden queda como **expirada** y se puede volver a cobrar.

Para el push y el QR, quien paga necesita tener **CoDi activado en la app de su banco**. El link de pago no lo requiere: se paga con tarjeta de débito o crédito en la página de Pey.

---

## Probarlo en tu computadora

Requisitos: **Node 22+**, **pnpm 11** y un Postgres (con Docker basta un comando).

No necesitas una API key de Pey ni acceso a ninguna base externa: el repo trae una base de demo ("Taquería Demo", con productos de $0.01) y un `.env` de ejemplo con el usuario de cocina.

1. **Base de demo:**
   ```bash
   docker compose up -d
   ```
   Sin Docker: crea un proyecto gratis en Supabase, pega [back/sql/demo-local.sql](back/sql/demo-local.sql) en su editor SQL y pon su cadena de conexión en `DATABASE_URL`. El script no corre si la base ya tiene datos.
2. **Variables de ejemplo:**
   ```bash
   cp back/.env.example back/.env
   ```
   En local el front no necesita `.env` ([front/.env.example](front/.env.example) muestra sus dos variables).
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

- Inicio (elegir comensal o cocina): <http://localhost:7001>
- Menú del comensal: <http://localhost:7001/menu?mesa=1>
- Cocina: <http://localhost:7001/login>

**Usuario de cocina (demo):**

Correo: `cocina@zuorden.demo`
Contraseña: `Pey-4a55ea-3873`


Vienen ya configurados en `back/.env.example` (`STAFF_EMAIL` y `STAFF_PASSWORD`).

Sin API key de Pey todo funciona (menú, pedidos, cocina, cancelar) excepto cobrar: los cobros muestran el aviso "Falta PEY_API_KEY". Para ver cobros CoDi reales, usa la demo desplegada o pon tu propia API key de Pey en `PEY_API_KEY`.

---

## Seguridad

- **La API key de Pey solo está en el backend.** El navegador nunca la ve.
- **Los precios y el total se calculan con la base de datos.** El navegador solo manda qué productos y cuántos; el backend rechaza cualquier precio o total que venga de fuera.
- **Tope por cobro** (`PEY_MAX_AMOUNT`): el backend no genera cobros mayores a ese monto.
- **La cocina requiere sesión**, tanto en la API como en el tiempo real. Si el token es falso, está vencido o no tiene firma, el acceso se rechaza.
- **Cada comensal solo ve su propio pedido**, que se identifica con un id imposible de adivinar. Del celular solo se guardan los últimos 4 dígitos.
- **Límites de uso** en el login, los pedidos y los cobros, más un límite de cobros push por número, para que nadie pueda mandar cobros a celulares ajenos.
- En producción el backend no arranca si falta alguna configuración crítica o si las claves son débiles.
- El front envía cabeceras de protección contra *clickjacking* e inyección de contenido, y los QR se generan en el navegador, sin servicios externos.

---

Zuorden © 2026