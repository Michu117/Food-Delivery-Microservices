# Despliegue de SkyDish (Patio de comidas) en Azure for Students

Scripts de Azure CLI que crean la arquitectura de la propuesta del Grupo 4:
SaaS sobre PaaS, VNet `10.20.0.0/16` con `snet-aca` (/26) y `snet-data` (/27),
NSG, tablas de ruteo, Container Apps con escala a cero, Cosmos DB (free tier),
Key Vault, la web como sitio estático en Azure Storage y Azure Policy.

> **Nota:** Static Web Apps (de la propuesta) no está disponible en las regiones que
> Azure for Students permite a esta suscripción, así que la web se publica en
> Azure Storage (sitio web estático, Standard LRS), que cuesta centavos al mes.

**Costo esperado: 0 a 5 USD al mes.** Todo escala a cero cuando no se usa.
Si quiere ver la creación recurso por recurso en el portal, siga
[`docs/guia-portal.md`](../docs/guia-portal.md).

| Script | Qué crea | Costo |
|---|---|---|
| `01-grupos-y-politicas.sh` | 3 grupos de recursos, Azure Policy, roles RBAC opcionales | 0 |
| `02-red.sh` | VNet, 2 subredes, 2 NSG, 2 tablas de ruteo | 0 |
| `03-datos-y-secretos.sh` | Cosmos DB para MongoDB (free tier), Key Vault y secretos (`mongo-uri`, `jwt-secret`, `internal-api-key`, Stripe) | 0 (Key Vault, centavos) |
| `04-aplicaciones.sh` | Log Analytics, entorno ACA en la VNet, identidad, 1 cuenta de Storage (sitio web estático), 5 Container Apps y el job de datos de demo | 0 dentro de la cuota gratuita |
| `05-actualizar-imagenes.sh` | Nueva revisión con la última imagen | 0 |
| `06-usuarios-y-grupos.sh` | Grupos de seguridad de Entra ID con roles RBAC (admins, devs, red, datos, lectura) | 0 |
| `pruebas.sh` | Flujo completo del patio (admin/local/cliente, pedido de 2 locales, caja, cocina) y pruebas de red/seguridad | 0 |
| `pausar.sh` / `reanudar.sh` | Detiene o inicia las 5 Container Apps | 0 |
| `99-eliminar-todo.sh` | Borra todo | — |

## Paso 0. Antes de empezar

1. Verifique sus regiones permitidas: **Portal → Policy → Assignments →
   "Allowed resource deployment regions" → Parameters**. Elija una y escríbala en
   `config.env` (`LOCATION`). Por defecto está `canadacentral`.
2. En el repositorio de GitHub, pestaña **Actions**, habilite los workflows.

## Paso 1. Publicar las imágenes (GitHub)

1. Actions → **Imágenes de contenedores (GHCR)** → *Run workflow*.
2. Al terminar, en su perfil de GitHub → **Packages** aparecen `skydish-auth`,
   `skydish-restaurant`, `skydish-order`, `skydish-payment`, `skydish-gateway` y
   `skydish-seed` (datos de demostración). Entre a cada uno → *Package settings* → **Change visibility → Public**.
   (Alternativa: dejarlos privados y llenar `GHCR_USER` y `GHCR_TOKEN` en `config.env`.)

## Paso 2. Crear la infraestructura (Azure Cloud Shell, Bash)

```bash
git clone https://github.com/Michu117/Food-Delivery-Microservices.git
cd Food-Delivery-Microservices && git checkout patio-comidas
cd infra
nano config.env            # revise LOCATION y GHCR_OWNER
chmod +x *.sh

./01-grupos-y-politicas.sh
./02-red.sh
# Claves externas opcionales (modo prueba). Las que omita quedan "no-configurado".
STRIPE_SECRET_KEY=sk_test_xxx ./03-datos-y-secretos.sh
./04-aplicaciones.sh
```

Al final, `04-aplicaciones.sh` imprime la URL del gateway, la URL de la web y
el token SAS para publicarla. También lanza el job `job-skydish-seed`, que carga
los datos de demostración (Cosmos DB solo acepta conexiones desde `snet-aca`, así
que el seed no puede correr desde Cloud Shell):

| Usuario | Rol |
|---|---|
| `admin@skydish.com` | admin del patio |
| `local@saborlojano.com`, `local@napoli.com`, `local@jugosdelvalle.com` | cocina de cada local |
| `cliente@demo.com` | cliente |

Contraseña: `SkyDish2026!` (o la que pase en `SEED_PASSWORD=... ./04-aplicaciones.sh`).
Para volver a cargarlos: `az containerapp job start -g rg-skydish-app -n job-skydish-seed`.

> **Si viene de la Unidad 1** (con repartidores): ejecute otra vez `03` y `04`.
> El 03 agrega `internal-api-key` y borra los secretos de Twilio/Resend; el 04
> borra `ca-delivery` y la cuenta de Storage de repartidores, y agrega a las apps
> existentes las variables nuevas (`INTERNAL_API_KEY`, `RESTAURANT_URL`, `ORDER_URL`).

## Paso 3. Publicar la web (GitHub)

En **Settings → Secrets and variables → Actions**:

| Tipo | Nombre | Valor |
|---|---|---|
| Variable | `GATEWAY_URL` | URL del gateway impresa por el paso 4 |
| Variable | `STRIPE_PUBLISHABLE_KEY` | `pk_test_...` (opcional) |
| Variable | `STORAGE_ACCOUNT_WEB` | nombre impreso por el paso 4 |
| Secreto | `AZURE_STORAGE_SAS_WEB` | token SAS impreso por el paso 4 |

Luego Actions → **Frontend (Azure Storage)** → *Run workflow*.

## Paso 4. Stripe (opcional, modo prueba)

1. En el panel de Stripe (modo prueba) cree un webhook hacia
   `https://<gateway>/payment/api/payment/webhook`.
2. Guarde su secreto y reinicie el servicio de pagos:

```bash
source common.sh
az keyvault secret set --vault-name "$KV" -n stripe-webhook-secret --value "whsec_xxx" -o none
./05-actualizar-imagenes.sh ca-payment
```

## Verificación

```bash
GW=https://<gateway>
curl $GW/health                         # ok
curl $GW/restaurant/api/locales         # los 3 locales del seed
curl -X POST $GW/order/internal/x       # 404: las rutas internas no se publican
./pruebas.sh                            # flujo completo + red y seguridad
```

La primera petición a cada servicio tarda unos segundos porque arranca desde cero réplicas.

## Rutas del gateway

| Prefijo público | Servicio interno | Puerto |
|---|---|---|
| `/auth/...` | `ca-auth` | 5001 |
| `/restaurant/...` | `ca-restaurant` | 5002 |
| `/payment/...` (incluye webhook de Stripe) | `ca-payment` | 5004 |
| `/order/...` (incluye Socket.IO en `/order/socket.io`) | `ca-order` | 5005 |
| `/<servicio>/internal/...` | — bloqueado (404) | — |

Las llamadas entre servicios van por la red interna con la cabecera
`x-internal-key` (secreto `internal-api-key`): order → `http://ca-restaurant`
(precios) y payment → `http://ca-order` (total y marcar pagado).

## Problemas frecuentes

- **El entorno de Container Apps no termina de crearse con `STRICT_EGRESS=true`.**
  Quite la regla de denegación y vuelva a ejecutar el paso 4:
  `az network nsg rule delete -g rg-skydish-net --nsg-name nsg-aca -n Deny-All-Outbound`
- **`RequestDisallowedByPolicy`.** La región elegida no está permitida por Azure for Students.
- **Error de free tier en Cosmos DB.** Solo se permite una cuenta gratuita por suscripción.
- **Una app no arranca (`ImagePullBackOff`).** El paquete de ghcr.io sigue privado.
- **Las imágenes subidas por los locales desaparecen.** Se guardan en el disco del
  contenedor, que se reinicia (las del seed vienen dentro de la imagen); en la
  Unidad 2 se moverán a Blob Storage cambiando solo `guardarImagen()`.
- **`pruebas.sh` falla en el login.** El job de seed no terminó o falló:
  `az containerapp job execution list -g rg-skydish-app -n job-skydish-seed -o table`.
- **Logs:** `az containerapp logs show -g rg-skydish-app -n ca-auth --follow`

## Pausar y reanudar

```bash
./pausar.sh     # detiene las 5 Container Apps (la API deja de responder)
./reanudar.sh   # las vuelve a iniciar; datos y configuración se conservan
```

También se puede hacer desde el portal: cada Container App → *Overview* → **Stop** / **Start**.
Mientras está en pausa, Cosmos DB, Key Vault, la red y la web en Storage se mantienen
(capas gratuitas o sin costo), así que reanudar tarda menos de un minuto.

## Dejar de gastar créditos

Con escala a cero no hay cargos de cómputo sin tráfico. Para borrar todo al terminar
el semestre: `./99-eliminar-todo.sh`.
