# Plan: SkyDish → Patio de comidas (Unidad 2)

> **Cómo usar este archivo:** cópialo a la raíz del repositorio, abre Claude Code ahí y escribe:
> `Lee PLAN_PATIO_COMIDAS.md y ejecútalo fase por fase. Al terminar cada fase, corre sus verificaciones, haz un commit y muéstrame un resumen antes de seguir.`

---

## 0. Contexto para Claude Code

Repositorio: `Michu117/Food-Delivery-Microservices`, rama base `azure-deploy`.
Proyecto universitario (UNL, Computación en la Nube). En la Unidad 1 se desplegó en **Azure for Students** con:
Container Apps (entorno con VNet propia), Cosmos DB for MongoDB, Key Vault, Storage (sitio web estático),
gateway Nginx como único ingreso, y scripts de Azure CLI en `infra/`.

El código original tiene microservicios **sin integrar**: el pedido se llena a mano, el pago cobra un monto fijo,
el restaurante no ve pedidos y el delivery es simulado. Acordamos con el docente:

1. **Eliminar delivery** por completo.
2. **Conectar todos los módulos** en un flujo completo.
3. Convertir el sistema en un **patio de comidas** con varios locales.
4. Mantenerlo desplegable en Azure con la misma arquitectura de red de la Unidad 1.

### Decisiones tomadas (cámbialas aquí si el grupo decide otra cosa)

| Tema | Decisión |
|---|---|
| Locales por pedido | **Varios.** Un carrito puede tener platos de varios locales; el pedido se divide en **subpedidos**, uno por local. |
| Pago | **Stripe (modo prueba)** y **"Pagar en caja"**. En caja, el administrador del patio marca el pedido como pagado. |
| Entrega | **Retiro en el local** con un **número de turno** (ej. `#045`). Sin delivery. |
| Idioma de la interfaz | Español. |

### Reglas para todo el trabajo

- Trabaja en una rama nueva: `git checkout -b patio-comidas` desde `azure-deploy`.
- **Nunca** subas secretos ni archivos `.env`. Usa `.env.example` con valores de ejemplo.
- No cambies la red de Azure (VNet, subredes, NSG, rutas) ni Azure Policy salvo lo indicado en la fase 6.
- Mantén ESM (`import`/`export`) y Express como están. Node 20.
- Los precios **siempre** se toman del servicio de locales, nunca del cliente.
- Un commit por fase, con mensaje en español.

---

## 1. Arquitectura objetivo

```
Navegador ──HTTPS──> Storage (web React)          ← una sola web: cliente / local / admin
Navegador ──HTTPS──> ca-gateway (Nginx) ──> ca-auth        :5001  usuarios y roles (JWT)
                                        ──> ca-restaurant  :5002  locales y menús
                                        ──> ca-order       :5005  pedidos, subpedidos, turnos, Socket.IO
                                        ──> ca-payment     :5004  Stripe + webhook
Servicio → servicio (red interna): order → restaurant (precios), payment → order (marcar pagado)
```

- **Se eliminan:** `delivery-service/`, `backend/delivery-service/`, la web de repartidores, `ca-delivery`,
  la cuenta de Storage `ST_DRIVER` y la ruta `/delivery/` del gateway.
- **Socket.IO** queda solo en `order-service` (ruta pública `/order/socket.io`).
- **Llamadas internas** entre servicios: cabecera `x-internal-key` con el secreto `INTERNAL_API_KEY`
  (Key Vault: `internal-api-key`). Las rutas internas viven bajo `/internal/...` y el gateway **no** las expone.

### Roles (un solo JWT, emitido por auth)

| Rol | Puede |
|---|---|
| `cliente` | Ver locales y menús, crear pedidos, pagar, ver sus pedidos y su estado en tiempo real. |
| `local` | Tiene `restauranteId`. Editar su menú y disponibilidad; ver y avanzar **sus** subpedidos. |
| `admin` | Crear locales y sus usuarios; ver todos los pedidos; marcar pago en caja; ver resumen del día. |

Payload del JWT: `{ id, nombre, email, rol, restauranteId? }`. Mismo `JWT_SECRET` en todos los servicios.
Todos los servicios usan un middleware común `verificarToken(rolesPermitidos)`.

### Estados

- **Pedido:** `pendiente_pago` → `pagado` → `completado` (cuando todos los subpedidos están `entregado`) | `cancelado`.
- **Subpedido:** `esperando_pago` → `recibido` → `preparando` → `listo` → `entregado`.

---

## 2. Fases

### Fase 1 — Limpieza y entorno local

1. Elimina `delivery-service/`, `backend/delivery-service/` y cualquier `node_modules/` versionado (agrega `.gitignore`).
2. Elimina rutas, modelos y controladores de login/usuarios **duplicados**:
   - `order-service`: `userRoutes.js`, `userController.js`, `userModel.js`.
   - `auth-service`: modelo y controlador de `DeliveryPersonnel`.
   - `restaurant-service`: login propio del restaurante y `SuperAdmin` (pasan a auth).
3. Crea `docker-compose.yml` en la raíz con: `mongo:7`, `auth`, `restaurant`, `order`, `payment`, `gateway`
   (usa `gateway/default.conf.template` con `AUTH_HOST=auth:5001`, etc.) y `web` (build de `frontend/`
   servido con Nginx en `:3000`). Gateway en `:8080`. Variables desde `.env` (crea `.env.example`).
4. Crea `scripts/seed.js` (o un servicio `seed` en compose) que cargue: 1 admin, 3 locales
   (ej. "Sabor Lojano", "Pizzería Napoli", "Jugos del Valle"), un usuario `local` por cada uno,
   4–5 platos por local con imagen y 1 cliente de prueba. Contraseña de demo: `SkyDish2026!`.

**Verificación:** `docker compose up -d --build` levanta todo; `curl localhost:8080/health` → `ok`; el seed corre sin errores.

### Fase 2 — Auth unificado (`backend/auth-service`)

1. Un solo modelo `Usuario { nombre, email (único), passwordHash, rol, restauranteId? }`.
2. Rutas:
   - `POST /api/auth/registro` (solo crea `cliente`)
   - `POST /api/auth/login` → `{ token, usuario }`
   - `GET /api/auth/yo` (con token)
   - `POST /api/auth/usuarios` (solo `admin`; crea usuarios `local` con `restauranteId`)
3. Carpeta compartida `backend/common/` con `verificarToken` y `verificarInterno` (clave interna).
   Para que entre en cada imagen, el **contexto de build pasa a ser `backend/`** y cada Dockerfile
   copia `common/` y su servicio (ver fase 7, "Docker").

**Verificación:** registro + login devuelven JWT con el rol correcto; `/yo` sin token → 401.

### Fase 3 — Locales y menús (`backend/restaurant-service`)

1. `Restaurant` pasa a ser **Local**: `nombre, descripcion, logo, abierto (bool)`. Quita datos de login.
2. `FoodItem` → **Plato**: `local, nombre, descripcion, precio, imagen, categoria, disponible`.
3. Rutas públicas: `GET /api/locales`, `GET /api/locales/:id/platos`.
4. Rutas `local` (solo su `restauranteId`): CRUD de platos, abrir/cerrar local.
5. Rutas `admin`: CRUD de locales.
6. **Interna:** `POST /internal/platos/validar` recibe `[{ platoId, cantidad }]` y devuelve
   `[{ platoId, nombre, precio, localId, localNombre, disponible }]`. Rechaza platos inexistentes o no disponibles.
7. Imágenes: mantener subida local por ahora, pero centraliza la ruta en una función `guardarImagen()`
   para poder pasarla a Blob Storage en la Unidad 2.

**Verificación:** el validador devuelve precios reales; un `local` no puede editar platos de otro local (403).

### Fase 4 — Pedidos (`backend/order-service`) — el centro del sistema

1. Modelo `Pedido`:
   ```
   { turno (número correlativo por día), clienteId, clienteNombre,
     subpedidos: [{ localId, localNombre, items:[{platoId,nombre,precio,cantidad}], subtotal, estado }],
     total, metodoPago: 'stripe'|'caja', estado, pagoId?, creadoEn }
   ```
2. `POST /api/pedidos` (cliente): recibe `{ items:[{platoId,cantidad}], metodoPago }`, llama a
   `restaurant /internal/platos/validar`, agrupa por local, calcula subtotales y total, asigna turno
   y guarda con estado `pendiente_pago`.
3. `GET /api/pedidos/mios` (cliente), `GET /api/pedidos/:id` (dueño o admin).
4. `GET /api/subpedidos/local` (rol `local`): subpedidos de su local con estado distinto de `esperando_pago`.
5. `PATCH /api/pedidos/:id/subpedidos/:localId` (rol `local`): avanza el estado en orden; al pasar
   todos a `entregado`, el pedido queda `completado`.
6. `PATCH /api/pedidos/:id/pago-caja` (rol `admin`): marca pagado.
7. **Interna:** `POST /internal/pedidos/:id/pagado` `{ pagoId }` (la llama payment). Idempotente.
8. Socket.IO con salas: `pedido:<id>` (cliente), `local:<localId>` (cocina), `admin`. Emitir
   `pedido:actualizado` en cada cambio. Autenticar el socket con el JWT.

**Verificación:** pedido con platos de 2 locales crea 2 subpedidos con totales correctos;
un precio enviado por el cliente se ignora.

### Fase 5 — Pagos (`backend/payment-service`)

1. `POST /api/pagos/intento` (cliente) `{ pedidoId }`: consulta el pedido en order (interno),
   crea el PaymentIntent con **`total` real × 100** y `metadata.pedidoId`. Devuelve `clientSecret`.
2. Webhook `payment_intent.succeeded`: verifica firma, guarda el pago y llama
   `order /internal/pedidos/:id/pagado`. Idempotente por `event.id`.
3. Elimina monto fijo, `orderId` inventado y Twilio/Resend si no se usan.

**Verificación:** con Stripe CLI (`stripe listen --forward-to localhost:8080/payment/api/payment/webhook`)
el pedido pasa a `pagado` y los subpedidos a `recibido`.

### Fase 6 — Frontend (una sola web, `frontend/`)

1. `src/config.js` con `API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8080'`.
   Reemplaza **todas** las URLs `http://localhost:50xx` por `${API_URL}/auth`, `/restaurant`, `/order`, `/payment`.
2. Contexto de sesión (`AuthContext`) con el JWT; rutas protegidas por rol.
3. **Cliente:** Inicio con locales → menú de cada local → carrito con platos de varios locales
   (agrupado por local, con subtotales) → elegir pago (Stripe o caja) → pantalla **"Mi pedido #turno"**
   con el estado de cada subpedido en tiempo real y aviso "Listo para retirar en …".
4. **Local:** "Cocina": tarjetas de subpedidos en columnas `recibido / preparando / listo`,
   botón para avanzar; actualización en tiempo real. "Menú": CRUD de platos y abrir/cerrar.
5. **Admin:** locales, usuarios de locales, pedidos del día, marcar pago en caja, total vendido.
6. Elimina páginas que ya no aplican (delivery, formularios de pedido manual, superadmin antiguo).

**Verificación:** el flujo completo funciona en `localhost:3000` con dos navegadores (cliente y local).

### Fase 7 — Docker y GitHub Actions

**Docker (cada servicio en `backend/<servicio>/Dockerfile`):**
1. Contexto de build = `backend/`. Plantilla:
   ```dockerfile
   FROM node:20-slim
   WORKDIR /app
   ENV NODE_ENV=production PORT=5005
   COPY order-service/package*.json ./
   RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
   COPY common ./common
   COPY order-service/ ./
   USER node
   EXPOSE 5005
   HEALTHCHECK CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
   CMD ["node", "index.js"]
   ```
   (Ajusta puerto y archivo de entrada por servicio; agrega una ruta `GET /health` en cada uno.)
2. `.dockerignore` en `backend/` y `frontend/` (excluye `node_modules`, `.env`, `uploads`, tests).
3. `frontend/Dockerfile` multi-etapa: `node:20` hace `npm ci && npm run build` con `ARG REACT_APP_API_URL`,
   y `nginx:alpine` sirve `build/` con *fallback* a `index.html` (rutas de React). Solo se usa en Docker Compose;
   en Azure el frontend sigue en Storage.
4. `docker-compose.yml` (fase 1) usa estos mismos Dockerfile con `context: ./backend`.

**GitHub Actions:**
1. `build-images.yml`:
   - Matriz sin `delivery`: `auth`, `restaurant`, `order`, `payment`, `gateway`.
   - `context: backend` y `file: backend/<servicio>-service/Dockerfile` (el gateway sigue con `context: gateway`).
   - `paths:` incluye `backend/common/**`.
   - Etiquetas `latest` y SHA del commit, como ahora.
2. Nuevo `ci.yml` (en cada push y pull request): instala dependencias y corre `npm test` de cada servicio,
   `npm run build` del frontend y `docker compose config` para validar el compose.
   Agrega al menos una prueba por servicio (por ejemplo, la validación de precios y el cálculo del total en order).
3. `deploy-frontends.yml`: un solo trabajo (`web`); compila con `REACT_APP_API_URL=${{ vars.GATEWAY_URL }}`,
   sin `sed`. Quita `STORAGE_ACCOUNT_DRIVER` y `AZURE_STORAGE_SAS_DRIVER`.
4. El despliegue a Container Apps se mantiene con `infra/05-actualizar-imagenes.sh` desde Cloud Shell:
   la cuenta de la UNL no permite crear *service principals* para que GitHub inicie sesión en Azure.

### Fase 8 — Nube (`infra/`, `gateway/`)

1. `infra/common.sh`: quita `ca-delivery|delivery|5003` de `SERVICES` y `ST_DRIVER`.
2. `infra/03-datos-y-secretos.sh`: agrega el secreto `internal-api-key` (aleatorio) y quita los de Twilio/Resend si ya no se usan.
3. `infra/04-aplicaciones.sh`: una sola cuenta de Storage; pasa `INTERNAL_API_KEY` y las URLs internas
   (`RESTAURANT_URL=http://ca-restaurant`, `ORDER_URL=http://ca-order`) como variables; quita delivery.
4. `gateway/default.conf.template`: quita `/delivery/` y `DELIVERY_HOST`; bloquea `/*/internal/` con `return 404`.
5. `infra/pruebas.sh`: reemplaza las pruebas de delivery por el **flujo completo**:
   login admin/local/cliente → menú → pedido de 2 locales → total correcto → pago en caja (admin) →
   local avanza a `listo` → cliente ve `listo`. Mantén las pruebas de red/seguridad
   (solo gateway externo, Cosmos solo snet-aca, rutas `/internal` bloqueadas desde Internet).
6. `infra/05`, `pausar.sh`, `reanudar.sh`, `99-eliminar-todo.sh`, `infra/README.md` y `docs/guia-portal.md`: quitar delivery.

**Verificación:** `bash -n infra/*.sh` sin errores; `docker compose` sigue funcionando.

### Fase 9 — Documentación

1. Reescribe `README.md` en español: qué es, roles, flujo, cómo levantar en local con Docker Compose,
   cómo desplegar en Azure (enlace a `infra/README.md`), usuarios de demo.
2. Agrega `docs/flujo.md` con el diagrama de estados del pedido y subpedido.

---

## 3. Lista final (Claude Code debe confirmar cada punto)

- [ ] No queda ninguna referencia a `delivery` (`grep -ri delivery` solo en historial/docs de cambios).
- [ ] No hay URLs `localhost:50xx` en el frontend.
- [ ] Los precios del pedido vienen del servicio de locales.
- [ ] El pago cobra el total real y marca el pedido como pagado.
- [ ] Cada local ve solo sus subpedidos y los cambios llegan en tiempo real al cliente.
- [ ] Las rutas `/internal/*` no son accesibles por el gateway.
- [ ] `docker compose up` + seed deja un sistema listo para demostrar.
- [ ] Las imágenes se construyen en GitHub Actions sin errores y `ci.yml` pasa en verde.
- [ ] No se versionó ningún secreto.
