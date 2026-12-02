// backend/order-service/utils/pedidos.js
//
// Cálculo puro del pedido (sin base de datos), para poder probarlo.

// Importes siempre en centavos exactos (evita 26.700000000000003).
export const redondear = (monto) => Math.round(Number(monto) * 100) / 100;

// Junta las cantidades del mismo plato y valida la forma de cada ítem.
// Lo que el cliente mande como precio se descarta aquí mismo.
//   items: [{ platoId, cantidad, ...lo que sea }]
//   -> { cantidades: Map<platoId, cantidad>, invalidos: [{ platoId, motivo }] }
export function agruparCantidades(items) {
  const invalidos = [];
  const cantidades = new Map();

  for (const item of items) {
    const platoId = item && item.platoId;
    const cantidad = item && item.cantidad;

    if (typeof platoId !== 'string' || !platoId) {
      invalidos.push({ platoId: platoId ?? null, motivo: 'plato_inexistente' });
      continue;
    }
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      invalidos.push({ platoId, motivo: 'cantidad_invalida' });
      continue;
    }
    cantidades.set(platoId, (cantidades.get(platoId) || 0) + cantidad);
  }

  return { cantidades, invalidos };
}

// Agrupa por local con los precios REALES que devolvió el servicio de locales.
//   validados:  [{ platoId, nombre, precio, localId, localNombre }]
//   cantidades: Map<platoId, cantidad>
//   -> { subpedidos: [{ localId, localNombre, items, subtotal }], total }
export function armarSubpedidos(validados, cantidades) {
  const porLocal = new Map();
  let total = 0;

  for (const plato of validados) {
    const cantidad = cantidades.get(plato.platoId) || 0;

    let subpedido = porLocal.get(plato.localId);
    if (!subpedido) {
      subpedido = { localId: plato.localId, localNombre: plato.localNombre, items: [], subtotal: 0 };
      porLocal.set(plato.localId, subpedido);
    }

    subpedido.items.push({
      platoId: plato.platoId,
      nombre: plato.nombre,
      precio: plato.precio,
      cantidad,
    });
    subpedido.subtotal = redondear(subpedido.subtotal + plato.precio * cantidad);
    total = redondear(total + plato.precio * cantidad);
  }

  return { subpedidos: [...porLocal.values()], total };
}
