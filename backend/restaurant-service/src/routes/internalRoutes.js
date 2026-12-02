// backend/restaurant-service/src/routes/internalRoutes.js
// Rutas servicio → servicio. Van protegidas con verificarInterno (cabecera
// x-internal-key) y el gateway no las expone.
import express from 'express';

import Plato from '../models/Plato.js';
import { asyncHandler } from '../utils/http.js';
import { idsBuscables, validarPlatos } from '../utils/validarPlatos.js';
import { verificarInterno } from '../../../common/middleware/verificarInterno.js';

const router = express.Router();

// POST /internal/platos/validar
//
// Recibe  [{ platoId, cantidad }, ...]  (o { items: [...] })
// Devuelve [{ platoId, nombre, precio, localId, localNombre, disponible }, ...]
//
// Los precios salen SIEMPRE de esta base, nunca del cliente. Si algún plato
// no existe, no está disponible o su local está cerrado se rechaza la
// petición entera (400) con el detalle de qué ítems fallaron.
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

    const platos = await Plato.find({ _id: { $in: idsBuscables(recibidos) } }).populate(
      'local',
      'nombre abierto'
    );
    const porId = new Map(platos.map((p) => [String(p._id), p]));

    const { resultado, invalidos } = validarPlatos(recibidos, porId);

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
