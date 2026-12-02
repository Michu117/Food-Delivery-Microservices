# Flujo del pedido

Un **pedido** es lo que paga el cliente: tiene un turno del día, un total y un método
de pago. Se divide en **subpedidos**, uno por local, que es lo que ve y avanza cada
cocina. Los precios siempre los pone `restaurant-service`.

## Estados del pedido

```mermaid
stateDiagram-v2
    [*] --> pendiente_pago: el cliente confirma el carrito
    pendiente_pago --> pagado: webhook de Stripe o cobro en caja
    pendiente_pago --> cancelado: el cliente o el admin lo cancelan
    pagado --> completado: todos los subpedidos están entregados
    completado --> [*]
    cancelado --> [*]
```

| Estado | Significado | Quién lo cambia |
|---|---|---|
| `pendiente_pago` | Creado, falta pagar. Las cocinas aún no lo ven. | — |
| `pagado` | Cobrado. Sus subpedidos pasan a `recibido`. | `payment` (webhook → `POST /internal/pedidos/:id/pagado`) o admin (`PATCH /api/pedidos/:id/pago-caja`) |
| `completado` | Todos los subpedidos entregados. | `order`, al entregar el último subpedido |
| `cancelado` | Anulado antes de pagar. No se puede cobrar ni cocinar. | cliente dueño o admin (`PATCH /api/pedidos/:id/cancelar`) |

Un pedido ya pagado no se puede cancelar. Si Stripe confirma el cobro de un pedido
que ya estaba cancelado, el pedido sigue cancelado y el cobro queda como
`reembolso_pendiente` para devolver el dinero desde el panel de Stripe.

## Estados del subpedido

```mermaid
stateDiagram-v2
    [*] --> esperando_pago: se crea con el pedido
    esperando_pago --> recibido: el pedido se paga
    recibido --> preparando: la cocina empieza
    preparando --> listo: «Listo para retirar en …»
    listo --> entregado: el cliente lo retira
    entregado --> [*]
```

- `esperando_pago → recibido` lo decide el pago (nunca la cocina).
- El resto lo avanza el local dueño, **un paso a la vez**
  (`PATCH /api/pedidos/:id/subpedidos/:localId`). Otro local recibe 403; avanzar un
  subpedido sin pagar o ya entregado da 409.

## Secuencia completa

```mermaid
sequenceDiagram
    actor C as Cliente
    participant O as order
    participant R as restaurant
    participant P as payment
    participant S as Stripe
    actor K as Cocina (local)

    C->>O: POST /api/pedidos (items, metodoPago)
    O->>R: POST /internal/platos/validar (x-internal-key)
    R-->>O: precios reales, local de cada plato
    O-->>C: pedido con turno (pendiente_pago), un subpedido por local
    alt Tarjeta
        C->>P: POST /api/pagos/intento (pedidoId)
        P->>O: GET /internal/pedidos/:id (total real)
        P->>S: PaymentIntent (total × 100)
        C->>S: confirma la tarjeta (Stripe.js)
        S->>P: webhook payment_intent.succeeded (firmado)
        P->>O: POST /internal/pedidos/:id/pagado
    else Caja
        Note over C,O: el admin cobra: PATCH /api/pedidos/:id/pago-caja
    end
    O-->>C: pedido:actualizado (pagado)
    O-->>K: pedido:actualizado (subpedido recibido)
    K->>O: avanza: preparando → listo
    O-->>C: «Listo para retirar en …»
    K->>O: entregado
    O-->>C: pedido completado
```

## Tiempo real (Socket.IO)

`order-service` publica Socket.IO en `/order/socket.io/` y autentica la conexión con
el mismo JWT. Cada cambio de un pedido emite `pedido:actualizado` a estas salas:

| Sala | Quién entra |
|---|---|
| `pedido:<id>` | el cliente dueño del pedido (se suscribe con `suscribir`) |
| `local:<localId>` | la cocina de ese local, solo con subpedidos ya pagados |
| `admin` | el panel del administrador |
