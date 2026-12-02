#!/usr/bin/env bash
# Crea una nueva revisión de cada Container App con la última imagen de ghcr.io.
# Úselo después de que el workflow "Imágenes de contenedores" termine.
#   ./05-actualizar-imagenes.sh            -> todas
#   ./05-actualizar-imagenes.sh ca-payment -> solo una
source "$(dirname "$0")/common.sh"

apps=("$@")
if [ ${#apps[@]} -eq 0 ]; then
  for svc in "${SERVICES[@]}"; do apps+=("${svc%%|*}"); done
  apps+=(ca-gateway)
fi

for name in "${apps[@]}"; do
  image="${name#ca-}"
  az containerapp update -g "$RG_APP" -n "$name" \
    --image "ghcr.io/$GHCR_OWNER/skydish-$image:$IMAGE_TAG" \
    --revision-suffix "r$(date +%s)" -o none
  ok "$name actualizado"
done

# Sin argumentos también se actualiza la imagen del job de datos de demostración.
if [ $# -eq 0 ] && az containerapp job show -g "$RG_APP" -n "$JOB_SEED" >/dev/null 2>&1; then
  az containerapp job update -g "$RG_APP" -n "$JOB_SEED" \
    --image "ghcr.io/$GHCR_OWNER/skydish-seed:$IMAGE_TAG" -o none
  ok "$JOB_SEED actualizado (lánzalo con: az containerapp job start -g $RG_APP -n $JOB_SEED)"
fi
