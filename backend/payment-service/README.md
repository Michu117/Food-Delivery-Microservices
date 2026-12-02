# payment-service

Cobros del Patio de comidas con **Stripe (modo prueba)**. El importe siempre
sale del `total` real del pedido en order-service, nunca del navegador.

## Rutas

| Método | Ruta (detrás del gateway: `/payment/...`) | Acceso | Qué hace |
|---|---|---|---|
| POST | `/api/pagos/intento` `{ pedidoId }` | cliente dueño del pedido | Consulta el pedido en order-service (`GET /internal/pedidos/:id`), crea o reutiliza el PaymentIntent con `total × 100` y `metadata.pedidoId`. Devuelve `{ clientSecret, pagoId, monto, moneda }`. |
| POST | `/api/payment/webhook` | Stripe (firma) | Verifica la firma, es idempotente por `event.id` y, en `payment_intent.succeeded`, llama a `POST /internal/pedidos/:id/pagado` de order-service. |

Los pedidos con `metodoPago: "caja"` no pasan por aquí: los cobra el admin en
order-service (`PATCH /api/pedidos/:id/pago-caja`).

## Variables de entorno

| Variable | Uso |
|---|---|
| `MONGO_URI` | Base de datos (colecciones `pagos` y `eventos`). |
| `JWT_SECRET` | Mismo secreto que auth-service. |
| `INTERNAL_API_KEY` | Cabecera `x-internal-key` hacia order-service. |
| `ORDER_URL` | URL interna de order-service (`http://order:5005` en Compose). |
| `STRIPE_SECRET_KEY` | Clave secreta de prueba (`sk_test_...`). |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del webhook (`whsec_...`). |
| `CORS_ORIGIN` | Orígenes permitidos, separados por coma. |

Las claves van en el `.env` de la raíz del repositorio (ignorado por git) o en
Key Vault en Azure. Nunca en archivos versionados.

## Ejecutar

Desde la raíz del repositorio: `docker compose up -d --build payment`.
Para probar el webhook en local, ver [`webhook-guide.md`](webhook-guide.md);
tarjetas de prueba en [`test-card-details.md`](test-card-details.md).
