// backend/restaurant-service/src/utils/validarPlatos.js
//
// Lógica pura del validador interno (sin base de datos), para poder probarla.
import mongoose from 'mongoose';

// Ids con forma válida de ObjectId, para buscarlos en la base.
export function idsBuscables(recibidos) {
  return recibidos
    .filter((item) => item && mongoose.isValidObjectId(item.platoId))
    .map((item) => String(item.platoId));
}

// recibidos: [{ platoId, cantidad }]
// porId:     Map<platoId, plato> con plato.local poblado ({ _id, nombre, abierto })
// -> { resultado: [{ platoId, nombre, precio, localId, localNombre, disponible }],
//      invalidos: [{ platoId, motivo }] }
//
// El precio sale SIEMPRE del plato guardado, nunca de lo recibido.
export function validarPlatos(recibidos, porId) {
  const resultado = [];
  const invalidos = [];

  for (const item of recibidos) {
    const platoIdCrudo = item && item.platoId;
    const cantidad = item && item.cantidad;

    if (!mongoose.isValidObjectId(platoIdCrudo)) {
      invalidos.push({ platoId: platoIdCrudo ?? null, motivo: 'plato_inexistente' });
      continue;
    }
    const platoId = String(platoIdCrudo);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      invalidos.push({ platoId, motivo: 'cantidad_invalida' });
      continue;
    }

    const plato = porId.get(platoId);
    if (!plato) {
      invalidos.push({ platoId, motivo: 'plato_inexistente' });
      continue;
    }
    if (!plato.disponible) {
      invalidos.push({ platoId, motivo: 'no_disponible' });
      continue;
    }
    if (!plato.local) {
      invalidos.push({ platoId, motivo: 'local_inexistente' });
      continue;
    }
    if (!plato.local.abierto) {
      invalidos.push({ platoId, motivo: 'local_cerrado' });
      continue;
    }

    resultado.push({
      platoId,
      nombre: plato.nombre,
      precio: plato.precio,
      localId: String(plato.local._id),
      localNombre: plato.local.nombre,
      disponible: plato.disponible,
    });
  }

  return { resultado, invalidos };
}
