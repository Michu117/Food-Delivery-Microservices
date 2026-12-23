# SkyDish — Patio de comidas

Sistema de pedidos para un **patio de comidas** con varios locales, construido con
microservicios Node.js y desplegable en **Azure for Students**. Proyecto de la
asignatura Computación en la Nube (UNL), Unidad 2.

Un cliente arma un solo carrito con platos de **varios locales**, paga una vez
(tarjeta con Stripe o en caja) y recibe un **número de turno**. El pedido se divide
en **subpedidos**, uno por local: cada cocina ve y prepara solo lo suyo, y el
cliente sigue el avance en tiempo real hasta que su comida está **lista para
retirar**. No hay entregas a domicilio.

## Roles

| Rol | Puede |
|---|---|
| `cliente` | Ver locales y menús, armar el carrito, pagar, ver sus pedidos y su estado en tiempo real, cancelar un pedido sin pagar. |
| `local` | Cocina de un local (`restauranteId`): editar su menú y disponibilidad, abrir/cerrar el local, ver y avanzar **sus** subpedidos. |
| `admin` | Administrar locales y sus usuarios, ver los pedidos del día y el total vendido, cobrar en caja, cancelar pedidos sin pagar. |

Un solo JWT, emitido por `auth`, con `{ id, nombre, email, rol, restauranteId? }`,
validado en todos los servicios con el middleware común `verificarToken`.

## Flujo

1. El cliente elige platos de uno o varios locales y confirma el pedido.
2. `order` pide a `restaurant` los **precios reales** (nunca se usan los del navegador),
   agrupa por local, calcula subtotales y total, y asigna el turno del día (`#001`, `#002`…).
3. Pago:
   - **Tarjeta:** `payment` cobra el total real con Stripe; el webhook confirma el pago.
   - **Caja:** el admin marca el pedido como pagado.
4. Los subpedidos pasan a **recibido** y aparecen en la cocina de cada local, que los
   avanza: *recibido → preparando → listo → entregado*.
5. El cliente ve cada cambio al instante (Socket.IO) y el aviso
   «Listo para retirar en …». Cuando todo está entregado, el pedido queda **completado**.

Diagramas de estados del pedido y del subpedido: [`docs/flujo.md`](docs/flujo.md).

## Arquitectura

```
Navegador ──> web (React)                   una sola web: cliente / local / admin
Navegador ──> gateway (Nginx) ──> auth        :5001  usuarios y roles (JWT)
                              ──> restaurant  :5002  locales, menús e imágenes
                              ──> order       :5005  pedidos, subpedidos, turnos, Socket.IO
                              ──> payment     :5004  Stripe + webhook
Red interna (x-internal-key):  order → restaurant (precios) · payment → order (total, pagado)
```

| Prefijo del gateway | Servicio |
|---|---|
| `/auth/` | auth-service |
| `/restaurant/` | restaurant-service (incluye `/restaurant/uploads/` con las imágenes) |
| `/order/` | order-service (incluye Socket.IO en `/order/socket.io/`) |
| `/payment/` | payment-service (incluye el webhook `/payment/api/payment/webhook`) |
| `/<servicio>/internal/…` | **bloqueado (404)**: solo se usa dentro de la red |

```
backend/
  common/              verificarToken (JWT y roles) y verificarInterno (x-internal-key)
  auth-service/        Usuario { nombre, email, passwordHash, rol, restauranteId? }
  restaurant-service/  Local, Plato, validador interno de precios, guardarImagen()
  order-service/       Pedido con subpedidos, turnos, Socket.IO
  payment-service/     Pago, Evento (idempotencia del webhook)
frontend/              React (CRA)
gateway/               Nginx: único punto de entrada
scripts/seed.js        datos de demostración
infra/                 scripts de Azure CLI
```

## Levantar en local (Docker Compose)

Requisitos: Docker con Compose v2.

```bash
cp .env.example .env          # opcional: todo tiene valores por defecto
docker compose up -d --build
```

| URL | Qué es |
|---|---|
| http://localhost:3000 | la web |
| http://localhost:8080 | el gateway (`/health` → `ok`) |

El servicio `seed` carga los datos de demostración al arrancar (se puede repetir:
`docker compose run --rm seed`).

### Usuarios de demostración

Contraseña de todos: **`SkyDish2026!`**

| Usuario | Rol |
|---|---|
| `admin@skydish.com` | admin del patio |
| `local@saborlojano.com` | cocina de *Sabor Lojano* |
| `local@napoli.com` | cocina de *Pizzería Napoli* |
| `local@jugosdelvalle.com` | cocina de *Jugos del Valle* |
| `cliente@demo.com` | cliente |

Para ver el tiempo real, abre el cliente y la cocina en dos navegadores (o una
ventana privada).

### Pagos con tarjeta (opcional)

Sin claves de Stripe funciona todo salvo el pago con tarjeta (el pago en caja no
las necesita). Para probarlo, en `.env`:

```bash
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...     # de la MISMA cuenta que la secreta
STRIPE_WEBHOOK_SECRET=whsec_...        # el que imprime stripe listen
```

```bash
stripe listen --forward-to localhost:8080/payment/api/payment/webhook
docker compose up -d --build payment web
```

Tarjeta de prueba: `4242 4242 4242 4242`, cualquier fecha futura y CVC. Más detalles en
[`backend/payment-service/webhook-guide.md`](backend/payment-service/webhook-guide.md).

## Pruebas

```bash
cd backend/order-service && npm ci && npm test     # igual en common, auth, restaurant y payment
```

En GitHub Actions, [`ci.yml`](.github/workflows/ci.yml) corre las pruebas de cada
servicio, compila el frontend y valida `docker-compose.yml` en cada push y pull request.

## Desplegar en Azure

La misma arquitectura de red de la Unidad 1 (VNet con `snet-aca` y `snet-data`, NSG,
rutas, Container Apps con escala a cero, Cosmos DB free tier, Key Vault, Azure Policy)
con un solo gateway público. Paso a paso en [`infra/README.md`](infra/README.md)
(scripts de Azure CLI) o [`docs/guia-portal.md`](docs/guia-portal.md) (portal).

1. GitHub Actions publica las imágenes en ghcr.io (`build-images.yml`).
2. En Cloud Shell: `infra/01` a `infra/04` crean la infraestructura, las apps y cargan
   los datos de demostración con un job de Container Apps.
3. GitHub Actions publica la web en Azure Storage (`deploy-frontends.yml`).
4. `infra/pruebas.sh` recorre el flujo completo y revisa la red y la seguridad.

## Origen

Basado en el proyecto *SkyDish – Food Delivery Microservices* (créditos del equipo
original en [`members.md`](members.md) y [`submission.txt`](submission.txt)),
reorganizado como patio de comidas: sin repartidores, con todos los módulos
conectados en un solo flujo.

## APE 09

[Documentación de la práctica y reproducción de resultados](ape09/README.md)
