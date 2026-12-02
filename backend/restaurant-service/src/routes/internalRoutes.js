// backend/restaurant-service/src/routes/internalRoutes.js
// Rutas servicio → servicio. Van protegidas con verificarInterno (cabecera
// x-internal-key) y el gateway no las expone (se bloquean en la Fase 8).
import express from 'express';
import mongoose from 'mongoose';

import Plato from '../models/Plato.js';
import { asyncHandler } from '../utils/http.js';
import { verificarInterno } from '../../../common/middleware/verificarInterno.js';

const router = express.Router();

// POST /internal/platos/validar
//
// Recibe  [{ platoId, cantidad }, ...]
// Devuelve [{ platoId, nombre, precio, localId, localNombre, disponible }, ...]
//
// Los precios salen SIEMPRE de esta base, nunca del cliente. Si algún plato
// no existe, no está disponible o su local está cerrado se rechaza la petición entera (400) con el
// detalle de qué ítems fallaron.
router.post(
  '/platos/validar',
  verificarInterno,
  asyncHandler(async (req, res) => {
    const recibidos = Array.isArray(req.body) ? req.body : (req.body && req.body.items);

    if (!Array.isArray(recibidos) || recibidos.length === 0) {
      return res.status(400).json({
        message: 'Se esperaba una lista de ítems [{ platoId, cantidad }].',
      });
    }

    // 1) Validar forma de cada ítem antes de tocar la base.
    const invalidos = [];
    const ids = [];

    for (const item of recibidos) {
      const platoId = item && item.platoId;
      const cantidad = item && item.cantidad;

      if (!mongoose.isValidObjectId(platoId)) {
        invalidos.push({ platoId: platoId ?? null, motivo: 'plato_inexistente' });
        continue;
      }
      if (!Number.isInteger(cantidad) || cantidad < 1) {
        invalidos.push({ platoId: String(platoId), motivo: 'cantidad_invalida' });
        continue;
      }
      ids.push(String(platoId));
    }

    // 2) Traer todos los platos de una, con el nombre del local.
    const platos = await Plato.find({ _id: { $in: ids } }).populate('local', 'nombre abierto');
    const porId = new Map(platos.map((p) => [String(p._id), p]));

    // 3) Rechazar los inexistentes o no disponibles.
    const resultado = [];
    for (const item of recibidos) {
      const platoId = String(item.platoId);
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

    if (invalidos.length > 0) {
      return res.status(400).json({
        message: 'Hay platos inválidos o no disponibles en la petición.',
        invalidos,
      });
    }

    res.status(200).json(resultado);
  })
);

export default router;
