// backend/restaurant-service/src/routes/localesRoutes.js
// Locales del patio de comidas: consulta pública, CRUD de locales (admin) y
// alta de platos del propio local.
import express from 'express';
import mongoose from 'mongoose';

import Local from '../models/Local.js';
import Plato from '../models/Plato.js';
import upload from '../middleware/uploadMiddleware.js';
import { guardarImagen } from '../utils/imagenes.js';
import { asyncHandler, puedeEditarLocal, aBooleano } from '../utils/http.js';
import { verificarToken } from '../../../common/middleware/verificarToken.js';

const router = express.Router();

const idValido = (id) => mongoose.isValidObjectId(id);

// Responde 403 y devuelve false si el usuario no puede tocar ese local.
function exigirDueñoLocal(req, res, localId) {
  if (puedeEditarLocal(req, localId)) return true;
  res.status(403).json({ message: 'No puedes modificar un local que no te corresponde.' });
  return false;
}

// --------------------------------------------------------------- públicas

// Todos los locales. `abierto` permite que el frontend muestre "cerrado".
router.get(
  '/',
  asyncHandler(async (req, res) => {
    // Cosmos DB (API de MongoDB) solo ordena por campos con índice; se ordena en memoria.
    const locales = (await Local.find()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    res.status(200).json(locales);
  })
);

// Menú de un local. Devuelve también los agotados (`disponible: false`) para
// que el frontend los muestre como "agotado".
router.get(
  '/:id/platos',
  asyncHandler(async (req, res) => {
    if (!idValido(req.params.id)) return res.status(400).json({ message: 'Id de local no válido.' });

    const local = await Local.findById(req.params.id);
    if (!local) return res.status(404).json({ message: 'Local no encontrado.' });

    const platos = (await Plato.find({ local: local._id })).sort(
      (a, b) => a.categoria.localeCompare(b.categoria, 'es') || a.nombre.localeCompare(b.nombre, 'es')
    );
    res.status(200).json(platos);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!idValido(req.params.id)) return res.status(400).json({ message: 'Id de local no válido.' });

    const local = await Local.findById(req.params.id);
    if (!local) return res.status(404).json({ message: 'Local no encontrado.' });

    res.status(200).json(local);
  })
);

// ------------------------------------------------------------------ admin

// Crear un local. El usuario `local` correspondiente se da de alta después
// desde auth-service (POST /api/auth/usuarios).
router.post(
  '/',
  verificarToken(['admin']),
  upload.single('logo'),
  asyncHandler(async (req, res) => {
    const nombre = String(req.body.nombre || '').trim();
    if (!nombre) return res.status(400).json({ message: 'El nombre es obligatorio.' });

    const logo = await guardarImagen(req.file);

    const local = await Local.create({
      nombre,
      descripcion: String(req.body.descripcion || '').trim(),
      logo: logo || '',
      abierto: true,
    });

    res.status(201).json(local);
  })
);

router.put(
  '/:id',
  verificarToken(['admin']),
  upload.single('logo'),
  asyncHandler(async (req, res) => {
    if (!idValido(req.params.id)) return res.status(400).json({ message: 'Id de local no válido.' });

    const local = await Local.findById(req.params.id);
    if (!local) return res.status(404).json({ message: 'Local no encontrado.' });

    if (req.body.nombre !== undefined) {
      const nombre = String(req.body.nombre).trim();
      if (!nombre) return res.status(400).json({ message: 'El nombre no puede quedar vacío.' });
      local.nombre = nombre;
    }
    if (req.body.descripcion !== undefined) {
      local.descripcion = String(req.body.descripcion).trim();
    }
    const abierto = aBooleano(req.body.abierto);
    if (abierto !== null) local.abierto = abierto;

    const logo = await guardarImagen(req.file);
    if (logo) local.logo = logo;

    await local.save();
    res.status(200).json(local);
  })
);

// Borrar un local y todo su menú.
router.delete(
  '/:id',
  verificarToken(['admin']),
  asyncHandler(async (req, res) => {
    if (!idValido(req.params.id)) return res.status(400).json({ message: 'Id de local no válido.' });

    const local = await Local.findById(req.params.id);
    if (!local) return res.status(404).json({ message: 'Local no encontrado.' });

    await Plato.deleteMany({ local: local._id });
    await local.deleteOne();

    res.status(200).json({ message: `Local "${local.nombre}" eliminado junto con su menú.` });
  })
);

// ------------------------------------------------------- abrir / cerrar

router.patch(
  '/:id/abierto',
  verificarToken(['admin', 'local']),
  asyncHandler(async (req, res) => {
    if (!idValido(req.params.id)) return res.status(400).json({ message: 'Id de local no válido.' });

    const abierto = aBooleano(req.body.abierto);
    if (abierto === null) {
      return res.status(400).json({ message: 'abierto debe ser true o false.' });
    }
    if (!exigirDueñoLocal(req, res, req.params.id)) return;

    const local = await Local.findByIdAndUpdate(req.params.id, { abierto }, { new: true });
    if (!local) return res.status(404).json({ message: 'Local no encontrado.' });

    res.status(200).json(local);
  })
);

// ------------------------------------------------------- menú: crear plato

router.post(
  '/:id/platos',
  verificarToken(['admin', 'local']),
  upload.single('imagen'),
  asyncHandler(async (req, res) => {
    if (!idValido(req.params.id)) return res.status(400).json({ message: 'Id de local no válido.' });
    if (!exigirDueñoLocal(req, res, req.params.id)) return;

    const local = await Local.findById(req.params.id);
    if (!local) return res.status(404).json({ message: 'Local no encontrado.' });

    const nombre = String(req.body.nombre || '').trim();
    if (!nombre) return res.status(400).json({ message: 'El nombre es obligatorio.' });

    const precio = Number(req.body.precio);
    if (!Number.isFinite(precio) || precio < 0) {
      return res.status(400).json({ message: 'El precio debe ser un número mayor o igual a 0.' });
    }

    const imagen = (await guardarImagen(req.file)) || String(req.body.imagen || '').trim();
    if (!imagen) return res.status(400).json({ message: 'La imagen es obligatoria.' });

    const plato = await Plato.create({
      local: local._id,
      nombre,
      descripcion: String(req.body.descripcion || '').trim(),
      precio,
      imagen,
      categoria: String(req.body.categoria || '').trim() || 'Platos',
      disponible: aBooleano(req.body.disponible) ?? true,
    });

    res.status(201).json(plato);
  })
);

export default router;
