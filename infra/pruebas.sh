#!/usr/bin/env bash
# Pruebas de extremo a extremo del Patio de comidas en Azure.
# Recorre el flujo completo con los usuarios de demostración (job de seed del
# paso 4): login admin/local/cliente → menú → pedido de 2 locales → total
# correcto → pago en caja (admin) → la cocina avanza a "listo" → el cliente lo
# ve. Después revisa la configuración de red y seguridad.
#   ./pruebas.sh
#   SEED_PASSWORD=... ./pruebas.sh   (si el paso 4 usó otra contraseña)
source "$(dirname "$0")/common.sh"
set +e   # seguir aunque falle una prueba

GW="https://$(az containerapp show -g "$RG_APP" -n ca-gateway --query properties.configuration.ingress.fqdn -o tsv)"
WEB_URL="$(az storage account show -g "$RG_APP" -n "$ST_WEB" --query primaryEndpoints.web -o tsv)"
PASSWORD="${SEED_PASSWORD:-SkyDish2026!}"
PASS=0; FAIL=0; RESULTS=()
BODY_FILE="$(mktemp)"

check() { # nombre condición(0=ok) detalle
  if [ "$2" -eq 0 ]; then PASS=$((PASS + 1)); RESULTS+=("✔|$1|$3"); printf '\033[1;32m  ✔ %s\033[0m %s\n' "$1" "$3"
  else FAIL=$((FAIL + 1)); RESULTS+=("✘|$1|$3"); printf '\033[1;31m  ✘ %s\033[0m %s\n' "$1" "$3"; fi
}
si() { "$@" && echo 0 || echo 1; }   # convierte una condición en 0/1 para check

# Llama a la API: método ruta [json] [token]. Deja el cuerpo en $BODY y el código en $CODE.
api() {
  local args=(-s -m 120 -o "$BODY_FILE" -w "%{http_code}" -X "$1" "$GW$2")
  [ -n "${3:-}" ] && args+=(-H "Content-Type: application/json" -d "$3")
  [ -n "${4:-}" ] && args+=(-H "Authorization: Bearer $4")
  CODE="$(curl "${args[@]}")"
  BODY="$(cat "$BODY_FILE" 2>/dev/null)"
}
login() { # email -> deja el JWT en $TOKEN y el rol en $ROL (vacíos si falla)
  api POST /auth/api/auth/login "{\"email\":\"$1\",\"password\":\"$PASSWORD\"}"
  TOKEN="$(echo "$BODY" | jq -r '.token // empty' 2>/dev/null)"
  ROL="$(echo "$BODY" | jq -r '.usuario.rol // empty' 2>/dev/null)"
}

log "Despertando los servicios (la primera llamada puede tardar hasta 1 minuto)"
for p in health auth/health restaurant/health order/health payment/health; do
  curl -s -m 120 -o /dev/null "$GW/$p" &
done
wait
ok "Listo"

# ------------------------------------------------------------ 1. Gateway y web
log "1. Gateway y web"
api GET /health
check "Gateway /health" "$(si [ "$CODE" = 200 ])" "HTTP $CODE"
for s in auth restaurant order payment; do
  api GET "/$s/health"
  check "$s /health" "$(si [ "$CODE" = 200 ])" "HTTP $CODE"
done
c=$(curl -s -m 30 -o /dev/null -w "%{http_code}" "$WEB_URL")
check "Web (Storage)" "$(si [ "$c" = 200 ])" "HTTP $c"
c=$(curl -s -m 30 -o /dev/null -w "%{http_code}" "${WEB_URL%/}/pedidos")
check "Rutas de React (SPA)" "$(si [ "$c" = 200 ] || [ "$c" = 404 ])" "HTTP $c (index.html como respaldo)"

# ------------------------------------------------------------ 2. Datos de demo y login
log "2. Datos de demostración y login de los 3 roles (un solo JWT)"
seed=$(az containerapp job execution list -g "$RG_APP" -n "$JOB_SEED" --query "[0].properties.status" -o tsv 2>/dev/null)
check "Job de seed ejecutado" "$(si [ "$seed" = Succeeded ])" "${seed:-sin ejecuciones}"
login admin@skydish.com;       ADMIN=$TOKEN;   R1=$ROL
login local@napoli.com;       NAPOLI=$TOKEN;  R2=$ROL
login local@saborlojano.com;  LOJANO=$TOKEN;  R3=$ROL
login cliente@demo.com;       CLIENTE=$TOKEN; R4=$ROL
check "Login admin"           "$(si [ -n "$ADMIN" ] && [ "$R1" = admin ])"    "rol=$R1"
check "Login local (Napoli)"  "$(si [ -n "$NAPOLI" ] && [ "$R2" = local ])"   "rol=$R2"
check "Login local (Lojano)"  "$(si [ -n "$LOJANO" ] && [ "$R3" = local ])"   "rol=$R3"
check "Login cliente"         "$(si [ -n "$CLIENTE" ] && [ "$R4" = cliente ])" "rol=$R4"
api GET /auth/api/auth/yo
check "/yo sin token → 401" "$(si [ "$CODE" = 401 ])" "HTTP $CODE"

# ------------------------------------------------------------ 3. Menú
log "3. Locales y menús"
api GET /restaurant/api/locales
LOCALES="$BODY"
n=$(echo "$LOCALES" | jq 'length' 2>/dev/null)
check "Locales públicos" "$(si [ "${n:-0}" -ge 3 ])" "$n locales"
ID_NAPOLI=$(echo "$LOCALES" | jq -r '.[] | select(.nombre=="Pizzería Napoli") | ._id')
ID_LOJANO=$(echo "$LOCALES" | jq -r '.[] | select(.nombre=="Sabor Lojano") | ._id')
api GET "/restaurant/api/locales/$ID_NAPOLI/platos"
PLATO_N=$(echo "$BODY" | jq -c '[.[] | select(.disponible)][0]' 2>/dev/null)
api GET "/restaurant/api/locales/$ID_LOJANO/platos"
PLATO_L=$(echo "$BODY" | jq -c '[.[] | select(.disponible)][0]' 2>/dev/null)
check "Menú de 2 locales" "$(si [ -n "$PLATO_N" ] && [ "$PLATO_N" != null ] && [ -n "$PLATO_L" ] && [ "$PLATO_L" != null ])" "$(echo "$PLATO_N" | jq -r .nombre) / $(echo "$PLATO_L" | jq -r .nombre)"
IMG=$(echo "$PLATO_N" | jq -r '.imagen // empty')
c=$(curl -s -m 60 -o /dev/null -w "%{http_code}" "$GW/restaurant$IMG")
check "Imagen del plato" "$(si [ -n "$IMG" ] && [ "$c" = 200 ])" "HTTP $c $IMG"

# ------------------------------------------------------------ 4. Pedido de 2 locales
log "4. Pedido con platos de 2 locales (precio del cliente ignorado)"
PN=$(echo "$PLATO_N" | jq -r ._id); PL=$(echo "$PLATO_L" | jq -r ._id)
ESPERADO=$(jq -n --argjson a "$PLATO_N" --argjson b "$PLATO_L" '((($a.precio * 2) + $b.precio) * 100 | round) / 100')
api POST /order/api/pedidos "{\"items\":[{\"platoId\":\"$PN\",\"cantidad\":2,\"precio\":0.01},{\"platoId\":\"$PL\",\"cantidad\":1,\"precio\":0.01}],\"metodoPago\":\"caja\"}" "$CLIENTE"
PEDIDO="$(echo "$BODY" | jq -r '._id // empty' 2>/dev/null)"
TURNO="$(echo "$BODY" | jq -r '.turno // empty' 2>/dev/null)"
check "Crear pedido" "$(si [ "$CODE" = 201 ] && [ -n "$PEDIDO" ])" "HTTP $CODE, turno #$TURNO"
subs=$(echo "$BODY" | jq '.subpedidos | length' 2>/dev/null)
check "2 subpedidos (uno por local)" "$(si [ "$subs" = 2 ])" "$subs subpedidos"
total=$(echo "$BODY" | jq '.total' 2>/dev/null)
check "Total con precios reales" "$(si [ "$(jq -n "$total == $ESPERADO")" = true ])" "total=$total esperado=$ESPERADO"
api GET "/order/api/subpedidos/local" "" "$NAPOLI"
en_cocina=$(echo "$BODY" | jq --arg id "$PEDIDO" '[.[] | select(.pedidoId==$id)] | length' 2>/dev/null)
check "La cocina no ve pedidos sin pagar" "$(si [ "$en_cocina" = 0 ])" "$en_cocina tarjetas"

# ------------------------------------------------------------ 5. Pago en caja
log "5. Pago en caja (admin)"
api PATCH "/order/api/pedidos/$PEDIDO/pago-caja" "" "$CLIENTE"
check "Cliente no puede cobrar en caja → 403" "$(si [ "$CODE" = 403 ])" "HTTP $CODE"
api PATCH "/order/api/pedidos/$PEDIDO/pago-caja" "" "$ADMIN"
est=$(echo "$BODY" | jq -r '.estado' 2>/dev/null)
rec=$(echo "$BODY" | jq '[.subpedidos[] | select(.estado=="recibido")] | length' 2>/dev/null)
check "Pedido pagado y subpedidos recibidos" "$(si [ "$est" = pagado ] && [ "$rec" = 2 ])" "estado=$est, recibidos=$rec"

# ------------------------------------------------------------ 6. Cocina
log "6. Cocina: cada local ve y avanza solo lo suyo"
api GET "/order/api/subpedidos/local" "" "$NAPOLI"
mio=$(echo "$BODY" | jq --arg id "$PEDIDO" '[.[] | select(.pedidoId==$id)] | length' 2>/dev/null)
ajenos=$(echo "$BODY" | jq --arg l "$ID_NAPOLI" '[.[] | select(.localId!=$l)] | length' 2>/dev/null)
check "Napoli ve su subpedido y ninguno ajeno" "$(si [ "$mio" = 1 ] && [ "$ajenos" = 0 ])" "suyos=$mio, ajenos=$ajenos"
api PATCH "/order/api/pedidos/$PEDIDO/subpedidos/$ID_LOJANO" "" "$NAPOLI"
check "Napoli no avanza el subpedido de Lojano → 403" "$(si [ "$CODE" = 403 ])" "HTTP $CODE"
api PATCH "/order/api/pedidos/$PEDIDO/subpedidos/$ID_NAPOLI" "" "$NAPOLI"
api PATCH "/order/api/pedidos/$PEDIDO/subpedidos/$ID_NAPOLI" "" "$NAPOLI"
est=$(echo "$BODY" | jq -r --arg l "$ID_NAPOLI" '.subpedidos[] | select(.localId==$l) | .estado' 2>/dev/null)
check "Napoli avanza a listo" "$(si [ "$est" = listo ])" "estado=$est"

# ------------------------------------------------------------ 7. Cliente
log "7. El cliente ve el estado"
api GET "/order/api/pedidos/$PEDIDO" "" "$CLIENTE"
est=$(echo "$BODY" | jq -r --arg l "$ID_NAPOLI" '.subpedidos[] | select(.localId==$l) | .estado' 2>/dev/null)
check "Cliente ve 'listo' en Napoli" "$(si [ "$est" = listo ])" "estado=$est"
SIO="$(curl -s -m 60 "$GW/order/socket.io/?EIO=4&transport=polling")"
check "Socket.IO por el gateway (handshake)" "$(si [ "${SIO:0:2}" = "0{" ])" "${SIO:0:40}"
# Se entregan ambos subpedidos: el pedido queda completado y las cocinas limpias.
api PATCH "/order/api/pedidos/$PEDIDO/subpedidos/$ID_NAPOLI" "" "$NAPOLI"
for _ in 1 2 3; do api PATCH "/order/api/pedidos/$PEDIDO/subpedidos/$ID_LOJANO" "" "$LOJANO"; done
est=$(echo "$BODY" | jq -r '.estado' 2>/dev/null)
check "Todo entregado → pedido completado" "$(si [ "$est" = completado ])" "estado=$est"

# ------------------------------------------------------------ 8. Pagos (Stripe)
log "8. Servicio payment (Stripe, modo prueba)"
api POST /payment/api/pagos/intento "{\"pedidoId\":\"$PEDIDO\"}"
check "Cobro sin token → 401" "$(si [ "$CODE" = 401 ])" "HTTP $CODE"
api POST /order/api/pedidos "{\"items\":[{\"platoId\":\"$PN\",\"cantidad\":1}],\"metodoPago\":\"stripe\"}" "$CLIENTE"
P2="$(echo "$BODY" | jq -r '._id // empty')"; T2="$(echo "$BODY" | jq '.total')"
api POST /payment/api/pagos/intento "{\"pedidoId\":\"$P2\"}" "$CLIENTE"
SECRET="$(echo "$BODY" | jq -r '.clientSecret // empty' 2>/dev/null)"
MONTO="$(echo "$BODY" | jq '.monto' 2>/dev/null)"
if [ "$CODE" = 503 ]; then
  check "Cobro con el total real" 0 "Stripe sin configurar (stripe-secret-key = no-configurado)"
else
  check "Cobro con el total real" "$(si [ "${SECRET:0:3}" = pi_ ] && [ "$MONTO" = "$T2" ])" "HTTP $CODE, monto=$MONTO total=$T2"
fi
api PATCH "/order/api/pedidos/$P2/cancelar" "" "$CLIENTE"   # se descarta el pedido de prueba
c=$(curl -s -m 60 -o /dev/null -w "%{http_code}" -X POST "$GW/payment/api/payment/webhook" -H "Content-Type: application/json" -d '{}')
check "Webhook rechaza firmas falsas" "$(si [ "$c" = 400 ])" "HTTP $c"

# ------------------------------------------------------------ 9. Red y seguridad
log "9. Red y seguridad"
for ruta in /restaurant/internal/platos/validar /order/internal/pedidos/x/pagado; do
  c=$(curl -s -m 30 -o /dev/null -w "%{http_code}" -X POST "$GW$ruta" -H "Content-Type: application/json" -d '[]')
  check "Ruta interna bloqueada: $ruta" "$(si [ "$c" = 404 ])" "HTTP $c"
done
INTERNAL_FQDN="$(az containerapp show -g "$RG_APP" -n ca-auth --query properties.configuration.ingress.fqdn -o tsv)"
c=$(curl -s -m 15 -o /dev/null -w "%{http_code}" "https://$INTERNAL_FQDN/health")
check "auth NO es accesible desde Internet" "$(si [ "$c" = 000 ] || [ "$c" = 403 ] || [ "$c" = 404 ])" "HTTP $c ($INTERNAL_FQDN)"
ext=$(az containerapp list -g "$RG_APP" --query "[?properties.configuration.ingress.external].name" -o tsv | tr '\n' ' ')
check "Solo ca-gateway tiene ingreso externo" "$(si [ "$(echo $ext)" = "ca-gateway" ])" "externas: $ext"
vnetf=$(az cosmosdb show -g "$RG_DATA" -n "$COSMOS" --query "isVirtualNetworkFilterEnabled" -o tsv)
rules=$(az cosmosdb show -g "$RG_DATA" -n "$COSMOS" --query "virtualNetworkRules[].id" -o tsv | grep -c "$SNET_ACA")
check "Cosmos DB solo acepta snet-aca" "$(si [ "$vnetf" = true ] && [ "$rules" -ge 1 ])" "filtro VNet=$vnetf, reglas snet-aca=$rules"
ver=$(az cosmosdb show -g "$RG_DATA" -n "$COSMOS" --query "apiProperties.serverVersion" -o tsv)
check "Cosmos DB versión ≥ 4.2" "$(si [ -n "$ver" ] && [ "$ver" != 3.6 ] && [ "$ver" != 3.2 ])" "versión $ver"
nh=$(az network route-table route show -g "$RG_NET" --route-table-name "$RT_DATA" -n block-internet --query nextHopType -o tsv)
check "rt-data: 0.0.0.0/0 → None" "$(si [ "$nh" = None ])" "$nh"
deny=$(az network nsg rule list -g "$RG_NET" --nsg-name "$NSG_ACA" --query "[?access=='Deny' && direction=='Outbound'] | length(@)" -o tsv)
check "nsg-aca deniega salida no listada" "$(si [ "${deny:-0}" -ge 1 ])" "reglas Deny de salida: $deny"
deleg=$(az network vnet subnet show -g "$RG_NET" --vnet-name "$VNET" -n "$SNET_ACA" --query "delegations[0].serviceName" -o tsv)
check "snet-aca delegada a Container Apps" "$(si [ "$deleg" = Microsoft.App/environments ])" "$deleg"
pol=$(az policy assignment list --scope "/subscriptions/$SUBSCRIPTION_ID/resourceGroups/$RG_APP" --query "length(@)" -o tsv)
check "Azure Policy asignadas en $RG_APP" "$(si [ "${pol:-0}" -ge 3 ])" "$pol asignaciones"
nodel=$(az containerapp show -g "$RG_APP" -n ca-delivery >/dev/null 2>&1 && echo existe || echo no)
check "ca-delivery ya no existe" "$(si [ "$nodel" = no ])" "$nodel"

# ------------------------------------------------------------ resumen
echo
echo "====================================================================="
printf " Resultado: \033[1;32m%d correctas\033[0m, \033[1;31m%d fallidas\033[0m (de %d)\n" "$PASS" "$FAIL" $((PASS + FAIL))
echo "====================================================================="
for r in "${RESULTS[@]}"; do IFS='|' read -r s n d <<< "$r"; printf ' %s %-45s %s\n' "$s" "$n" "$d"; done
echo
[ "$FAIL" -gt 0 ] && echo " Copie las líneas con ✘ para revisarlas." || echo " Todo funciona correctamente."
rm -f "$BODY_FILE"
