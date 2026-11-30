// backend/restaurant-service/src/routes/platosRoutes.js
// Edición y borrado de platos. El dueño es el local al que pertenece el
// plato: un usuario 'local' no puede tocar los platos de otro local (403).
import express from 'express';
import mongoose from 'mongoose';

import Plato from '../models/Plato.js';
import upload from '../middleware/uploadMiddleware.js';
import { guardarImagen } from '../utils/imagenes.js';
import { asyncHandler, puedeEditarLocal, aBooleano } from '../utils/http.js';
import { verificarToken } from '../../../common/middleware/verificarToken.js';

const router = express.Router();

router.put(
  '/:id',
  verificarToken(['admin', 'local']),
  upload.single('imagen'),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de plato no válido.' });
    }

    const plato = await Plato.findById(req.params.id);
    if (!plato) return res.status(404).json({ message: 'Plato no encontrado.' });

    if (!puedeEditarLocal(req, plato.local)) {
      return res.status(403).json({ message: 'No puedes modificar platos de otro local.' });
    }

    if (req.body.nombre !== undefined) {
      const nombre = String(req.body.nombre).trim();
      if (!nombre) return res.status(400).json({ message: 'El nombre no puede quedar vacío.' });
      plato.nombre = nombre;
    }
    if (req.body.precio !== undefined) {
      const precio = Number(req.body.precio);
      if (!Number.isFinite(precio) || precio < 0) {
        return res.status(400).json({ message: 'El precio debe ser un número mayor o igual a 0.' });
      }
      plato.precio = precio;
    }
    if (req.body.descripcion !== undefined) {
      plato.descripcion = String(req.body.descripcion).trim();
    }
    if (req.body.categoria !== undefined) {
      plato.categoria = String(req.body.categoria).trim() || 'Platos';
    }

    const disponible = aBooleano(req.body.disponible);
    if (disponible !== null) plato.disponible = disponible;

    const imagen = await guardarImagen(req.file);
    if (imagen) {
      plato.imagen = imagen;
    } else if (typeof req.body.imagen === 'string' && req.body.imagen.trim()) {
      plato.imagen = req.body.imagen.trim();
    }

    await plato.save();
    res.status(200).json(plato);
  })
);

router.delete(
  '/:id',
  verificarToken(['admin', 'local']),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de plato no válido.' });
    }

    const plato = await Plato.findById(req.params.id);
    if (!plato) return res.status(404).json({ message: 'Plato no encontrado.' });

    if (!puedeEditarLocal(req, plato.local)) {
      return res.status(403).json({ message: 'No puedes eliminar platos de otro local.' });
    }

    // El archivo de imagen se deja en disco: puede estar compartido (por
    // ejemplo, el logo de un local es también la imagen de un plato).
    await plato.deleteOne();
    res.status(200).json({ message: 'Plato eliminado.' });
  })
);

export default router;
