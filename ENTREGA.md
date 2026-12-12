# Zuorden × Pey: cómo probarlo

---

## Descripción del proyecto

**Zuorden × Pey: cobro CoDi en la mesa.** El cliente de un restaurante escanea el QR de su mesa, pide desde su celular y la orden llega al tablero de cocina en tiempo real. La orden se cobra a través de la API de Pey: con CoDi (solicitud de cobro al celular del cliente o QR CoDi en pantalla) o con tarjeta mediante un link de pago de Pey. Cuando Pey confirma el pago, la orden se marca como pagada sola, en cocina y en el celular del cliente, y se genera el ticket con el folio CoDi.

**Qué existía y qué se construyó:** Zuorden (menú por QR de mesa, tablero de cocina, tickets) existía antes. Durante el hackatón se construyó el módulo de cobro con la API de Pey (CoDi push, QR CoDi y link de pago con tarjeta) y la actualización automática de órdenes al confirmarse el pago, con revisión del estado de la transacción cada 3 segundos.

---

## Instrucciones para probarlo

### URLs y credenciales

- **Inicio:** `<URL de Vercel>`. Ahí eliges **Soy comensal** (menú de una mesa, sin sesión) o **Soy staff** (cocina y cobro).
- **Menú del cliente (sin sesión):** `<URL de Vercel>/menu?mesa=1`
- **Cocina y cobro:** `<URL de Vercel>/login`
  - Correo: `cocina@zuorden.demo`
  - Contraseña: `Pey-4a55ea-3873`
- **En tu computadora (desde GitHub):** sigue "Probarlo en tu computadora" del README. Usa una base de demo y el mismo usuario de cocina; para cobros CoDi reales usa la app desplegada.

### Monto de prueba

Los productos cuestan **$0.01 MXN**. Los cobros llegan a la **cuenta de pruebas de Pey del hackatón**, que no devuelve los pagos. Por seguridad, el sistema rechaza cualquier cobro mayor a $1.00.

**Requisito para pagar con CoDi:** el celular de quien paga debe tener **CoDi activado en la app de su banco**. Si no lo tiene, Pey responde "El teléfono no está registrado en Banxico" y la pantalla lo muestra. Sin CoDi, usa **Tarjeta**: abre la página de pago de Pey y acepta débito o crédito.

### Pasos

1. **Haz un pedido como cliente.** Abre el menú en tu celular (también puedes escanear un QR desde el botón "QR de mesas" en cocina). Toca un producto, abre "Ver pedido" y presiona **Enviar a cocina**.
2. **Velo llegar a cocina.** En otra pantalla, inicia sesión en `/login`. El pedido aparece al instante en **PENDIENTES**, con timbre. Puedes moverlo con **Iniciar** y **Terminar**.
3. **Cóbralo.** Desde la pantalla de seguimiento del cliente ("Paga tu cuenta con Pey") o desde cocina (botón **Cobrar con Pey** en la tarjeta de la orden), elige el método:
   - **Celular (CoDi):** escribe el número de 10 dígitos de quien paga; le llega la solicitud de cobro.
   - **QR (CoDi):** aparece un QR CoDi; se escanea desde la sección CoDi de la app del banco.
   - **Tarjeta (link de Pey):** se abre la página de pago de Pey (botón o QR para el celular) y se paga con débito o crédito.
4. **Aprueba el pago** en la app de tu banco, o termina el pago con tarjeta. El push expira en 6 minutos, el QR en 10 y el link en 30.

### Qué vas a ver al confirmarse el pago

- En unos 3 segundos, sin recargar, la tarjeta de la orden en cocina cambia de **"Esperando pago"** a **"Pagado"**, con timbre y aviso.
- En el celular del cliente aparece **"¡Pagado con CoDi!"** (o **"con tarjeta"**) con el ticket: artículos, total, método, **folio CoDi o link de Pey** y **transacción de Pey**. El ticket se puede imprimir.
- Si el cobro no se aprueba a tiempo, la orden muestra **"Cobro expiró"** y se puede enviar otro.

### Integración real

El backend usa la API productiva de Pey (`https://api.pey.mx`):

- `POST /codi/pn` genera el Mensaje de Cobro CoDi al celular.
- `POST /codi/qr` genera el QR CoDi.
- `POST /payment-link/create` genera el link de pago con tarjeta.
- `GET /transaction/{id}`, `GET /transaction/codi/qr/{id}` y `GET /payment-link/{id}` se consultan cada 3 segundos. Al recibir `PAID`, la orden se actualiza y se avisa en vivo a cocina y al cliente.
- La API key solo vive en el servidor, y el monto siempre se calcula en el servidor a partir de la base de datos.

**Repositorio:** `<URL del repo>` · **Video:** `<URL del video>`
