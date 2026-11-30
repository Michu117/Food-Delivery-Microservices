# Webhook de Stripe (local)

## 1. Claves

En la raíz del repositorio, en `.env` (está en `.gitignore`, nunca se sube):

```sh
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

## 2. Escuchar eventos

```sh
stripe listen --forward-to localhost:8080/payment/api/payment/webhook
```

Stripe CLI imprime un `whsec_...` de prueba: usa **ese** valor en
`STRIPE_WEBHOOK_SECRET` y reinicia el servicio (`docker compose up -d payment`).

## 3. Disparar un evento de prueba

```sh
stripe trigger payment_intent.succeeded
```

Sin el CLI, el evento se puede simular firmándolo con el mismo secreto:
Stripe valida `HMAC-SHA256(secreto, "${timestamp}.${cuerpo}")`.

## 4. Flujo real (el que usa la aplicación)

1. `POST /payment/api/pagos/intento` (cliente) con `{ pedidoId }` →
   payment-service consulta el total real en order-service y devuelve
   `clientSecret` del PaymentIntent.
2. El navegador confirma el pago con Stripe.js (tarjeta de prueba
   `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC).
3. Stripe entrega `payment_intent.succeeded` al webhook →
   order-service marca el pedido como `pagado` y sus subpedidos como
   `recibido`.

El webhook es **idempotente por `event.id`**: repetir la entrega no cambia
nada.
