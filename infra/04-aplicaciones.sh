#!/usr/bin/env bash
# Paso 4: Log Analytics, entorno de Container Apps en la VNet, identidad administrada,
# el sitio web estático en Storage, las 5 Container Apps (4 microservicios + gateway)
# y el job que carga los datos de demostración.
#
# Requisito: las imágenes ya deben existir en ghcr.io (workflow "Imágenes de contenedores").
# Contraseña de los usuarios de demo (opcional):  SEED_PASSWORD=... ./04-aplicaciones.sh
source "$(dirname "$0")/common.sh"

SNET_ACA_ID="$(snet_id "$SNET_ACA")"
KV_URI="$(az keyvault show -n "$KV" --query properties.vaultUri -o tsv)"
KV_URI="${KV_URI%/}"
KV_ID="$(az keyvault show -n "$KV" --query id -o tsv)"

# --------------------------------------------------------- Log Analytics
log "Creando Log Analytics con límite diario de 0,1 GB"
az monitor log-analytics workspace create -g "$RG_APP" -n "$LOG" -l "$LOCATION" \
  --retention-time 30 --quota 0.1 --tags "${TAGS[@]}" -o none
LOG_ID="$(az monitor log-analytics workspace show -g "$RG_APP" -n "$LOG" --query customerId -o tsv)"
LOG_KEY="$(az monitor log-analytics workspace get-shared-keys -g "$RG_APP" -n "$LOG" --query primarySharedKey -o tsv)"
ok "$LOG"

# ------------------------------------------------ Entorno de Container Apps
log "Creando entorno de Container Apps en snet-aca (tarda 5-10 minutos)"
if az containerapp env show -g "$RG_APP" -n "$CAE" >/dev/null 2>&1; then
  ok "$CAE ya existe"
else
  az containerapp env create -g "$RG_APP" -n "$CAE" -l "$LOCATION" \
    --enable-workload-profiles \
    --infrastructure-subnet-resource-id "$SNET_ACA_ID" \
    --logs-workspace-id "$LOG_ID" --logs-workspace-key "$LOG_KEY" \
    --tags "${TAGS[@]}" -o none
  ok "$CAE (perfil Consumption, ingreso externo solo para el gateway)"
fi

# ------------------------------------------------ Identidad administrada
log "Creando identidad administrada con acceso de lectura a Key Vault"
az identity create -g "$RG_APP" -n "$IDENTITY" -l "$LOCATION" --tags "${TAGS[@]}" -o none
ID_RES="$(az identity show -g "$RG_APP" -n "$IDENTITY" --query id -o tsv)"
ID_PRINCIPAL="$(az identity show -g "$RG_APP" -n "$IDENTITY" --query principalId -o tsv)"
retry az role assignment create --assignee-object-id "$ID_PRINCIPAL" --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" --scope "$KV_ID" -o none
ok "$IDENTITY -> Key Vault Secrets User"
warn "Esperando 60 s a que se propague el permiso..."
sleep 60

# ------------------------------------------- Frontend (Storage static website)
# Static Web Apps no está disponible en las regiones permitidas por Azure for Students,
# así que la web se publica como sitio web estático de una cuenta de Storage
# (Standard LRS: unos centavos al mes por pocos MB).
log "Creando la cuenta de Storage del frontend"
az storage account show -g "$RG_APP" -n "$ST_WEB" >/dev/null 2>&1 || \
  az storage account create -g "$RG_APP" -n "$ST_WEB" -l "$LOCATION" \
    --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 \
    --allow-blob-public-access false --https-only true --tags "${TAGS[@]}" -o none
WEB_KEY="$(az storage account keys list -g "$RG_APP" -n "$ST_WEB" --query "[0].value" -o tsv)"
# index.html también como página 404 para que funcionen las rutas de React
az storage blob service-properties update --account-name "$ST_WEB" --account-key "$WEB_KEY" \
  --static-website --index-document index.html --404-document index.html -o none
ok "$ST_WEB (sitio web estático habilitado)"
WEB_URL="$(az storage account show -g "$RG_APP" -n "$ST_WEB" --query primaryEndpoints.web -o tsv | sed 's#/$##')"
CORS_ORIGIN="$WEB_URL,http://localhost:3000"

# ------------------------------------- Limpieza del despliegue anterior (delivery)
# La Unidad 1 tenía repartidores: su Container App y su sitio web ya no se usan.
if az containerapp show -g "$RG_APP" -n ca-delivery >/dev/null 2>&1; then
  az containerapp delete -g "$RG_APP" -n ca-delivery --yes -o none && ok "ca-delivery eliminada"
fi
OLD_DRIVER="st${PREFIX}drv$SUFFIX"
if az storage account show -g "$RG_APP" -n "$OLD_DRIVER" >/dev/null 2>&1; then
  az storage account delete -g "$RG_APP" -n "$OLD_DRIVER" --yes -o none && ok "$OLD_DRIVER (web de repartidores) eliminada"
fi

# ------------------------------------------------------- Container Apps
REGISTRY_ARGS=()
if [ -n "$GHCR_USER" ] && [ -n "$GHCR_TOKEN" ]; then
  REGISTRY_ARGS=(--registry-server ghcr.io --registry-username "$GHCR_USER" --registry-password "$GHCR_TOKEN")
fi

kvref() { echo "$1=keyvaultref:$KV_URI/secrets/$1,identityref:$ID_RES"; }

deploy_app() { # nombre imagen puerto ingreso
  local name=$1 image=$2 port=$3 ingress=$4
  local img="ghcr.io/$GHCR_OWNER/skydish-$image:$IMAGE_TAG"
  local secrets=() envs=()

  if [ "$image" != "gateway" ]; then
    secrets=("$(kvref mongo-uri)" "$(kvref jwt-secret)" "$(kvref internal-api-key)")
    envs=("PORT=$port" "MONGO_URI=secretref:mongo-uri" "JWT_SECRET=secretref:jwt-secret"
          "INTERNAL_API_KEY=secretref:internal-api-key"
          "JWT_EXPIRES_IN=1d" "CORS_ORIGIN=$CORS_ORIGIN")
  fi
  case "$image" in
    order)
      # order → restaurant (precios reales). "Hoy" (turno del día) en hora de Ecuador.
      envs+=("RESTAURANT_URL=http://ca-restaurant" "TZ=America/Guayaquil") ;;
    payment)
      # payment → order (total real y marcar pagado).
      secrets+=("$(kvref stripe-secret-key)" "$(kvref stripe-webhook-secret)")
      envs+=("ORDER_URL=http://ca-order"
             "STRIPE_SECRET_KEY=secretref:stripe-secret-key" "STRIPE_WEBHOOK_SECRET=secretref:stripe-webhook-secret") ;;
  esac

  if az containerapp show -g "$RG_APP" -n "$name" >/dev/null 2>&1; then
    # Una app existente recibe también los secretos y variables nuevos.
    if [ ${#secrets[@]} -gt 0 ]; then
      az containerapp secret set -g "$RG_APP" -n "$name" --secrets "${secrets[@]}" -o none
    fi
    local update=(--image "$img" --revision-suffix "r$(date +%s)")
    [ ${#envs[@]} -gt 0 ] && update+=(--set-env-vars "${envs[@]}")
    # Variables de Twilio/Resend de la Unidad 1: se quitan solo si siguen ahí.
    local viejas
    viejas="$(az containerapp show -g "$RG_APP" -n "$name" -o tsv \
      --query "properties.template.containers[0].env[?contains(['TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_PHONE_NUMBER','RESEND_API_KEY'], name)].name")"
    if [ -n "$viejas" ]; then
      # shellcheck disable=SC2086
      update+=(--remove-env-vars $viejas)
    fi
    az containerapp update -g "$RG_APP" -n "$name" "${update[@]}" -o none
    if [ -n "$viejas" ]; then
      az containerapp secret remove -g "$RG_APP" -n "$name" -o none \
        --secret-names twilio-account-sid twilio-auth-token twilio-phone-number resend-api-key 2>/dev/null || true
    fi
    ok "$name actualizado"
    return
  fi

  local extra=()
  [ ${#secrets[@]} -gt 0 ] && extra+=(--secrets "${secrets[@]}")
  [ ${#envs[@]} -gt 0 ] && extra+=(--env-vars "${envs[@]}")

  az containerapp create -g "$RG_APP" -n "$name" --environment "$CAE" \
    --image "$img" "${REGISTRY_ARGS[@]}" \
    --ingress "$ingress" --target-port "$port" \
    --cpu 0.25 --memory 0.5Gi \
    --min-replicas 0 --max-replicas 1 \
    --user-assigned "$ID_RES" \
    "${extra[@]}" \
    --tags "${TAGS[@]}" -o none
  ok "$name ($ingress, puerto $port, escala 0-1)"
}

log "Desplegando microservicios con ingreso interno"
for svc in "${SERVICES[@]}"; do
  IFS='|' read -r name image port <<< "$svc"
  deploy_app "$name" "$image" "$port" internal
done

log "Desplegando el API Gateway con ingreso externo"
deploy_app ca-gateway gateway 80 external
GATEWAY_URL="https://$(az containerapp show -g "$RG_APP" -n ca-gateway --query properties.configuration.ingress.fqdn -o tsv)"

# ------------------------------------------------ Datos de demostración
# Cosmos DB solo acepta conexiones desde snet-aca, así que el seed corre como un
# job de Container Apps dentro del mismo entorno (no desde Cloud Shell). Es
# idempotente: se puede volver a lanzar con
#   az containerapp job start -g rg-skydish-app -n job-skydish-seed
log "Creando el job que carga los datos de demostración"
SEED_IMG="ghcr.io/$GHCR_OWNER/skydish-seed:$IMAGE_TAG"
if az containerapp job show -g "$RG_APP" -n "$JOB_SEED" >/dev/null 2>&1; then
  az containerapp job update -g "$RG_APP" -n "$JOB_SEED" --image "$SEED_IMG" -o none
else
  az containerapp job create -g "$RG_APP" -n "$JOB_SEED" --environment "$CAE" \
    --trigger-type Manual --replica-timeout 600 --replica-retry-limit 1 --parallelism 1 \
    --image "$SEED_IMG" "${REGISTRY_ARGS[@]}" \
    --cpu 0.25 --memory 0.5Gi \
    --mi-user-assigned "$ID_RES" \
    --secrets "$(kvref mongo-uri)" \
    --env-vars "MONGO_URI=secretref:mongo-uri" "SEED_PASSWORD=${SEED_PASSWORD:-SkyDish2026!}" \
    --tags "${TAGS[@]}" -o none
fi
az containerapp job start -g "$RG_APP" -n "$JOB_SEED" -o none
ok "$JOB_SEED lanzado (admin, 3 locales con su usuario, 15 platos y 1 cliente)"

# SAS de escritura para que GitHub Actions suba los archivos (válido 6 meses)
EXPIRY="$(date -u -d '+180 days' '+%Y-%m-%dT%H:%MZ')"
WEB_SAS="$(az storage container generate-sas --account-name "$ST_WEB" --account-key "$WEB_KEY" -n '$web' \
  --permissions acdlrw --expiry "$EXPIRY" --https-only -o tsv)"

cat <<EOF

=====================================================================
 Infraestructura lista
=====================================================================
 API Gateway:  $GATEWAY_URL   (prueba: $GATEWAY_URL/health)
 Web:          $WEB_URL

 Configure en GitHub (Settings > Secrets and variables > Actions):
   Variable GATEWAY_URL            = $GATEWAY_URL
   Variable STORAGE_ACCOUNT_WEB    = $ST_WEB
   Variable STRIPE_PUBLISHABLE_KEY = pk_test_... (opcional)
   Secreto  AZURE_STORAGE_SAS_WEB  = (ver abajo)
 Luego ejecute el workflow "Frontend (Azure Storage)".
 Si existen, borre STORAGE_ACCOUNT_DRIVER y AZURE_STORAGE_SAS_DRIVER (ya no se usan).

 Usuarios de demo (contraseña: SEED_PASSWORD, por defecto SkyDish2026!):
   admin@skydish.com · local@napoli.com · cliente@demo.com

 Webhook de Stripe (modo prueba): $GATEWAY_URL/payment/api/payment/webhook

 Token SAS (vence el $EXPIRY; no lo comparta):
   AZURE_STORAGE_SAS_WEB = $WEB_SAS
=====================================================================
EOF
