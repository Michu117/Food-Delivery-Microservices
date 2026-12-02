// backend/order-service/routes/internalRoutes.js
// Rutas servicio → servicio. Van protegidas con verificarInterno (cabecera
// x-internal-key) y el gateway no las expone (se bloquean en la Fase 8).
import express from 'express';
import mongoose from 'mongoose';

import Pedido from '../models/pedidoModel.js';
import { asyncHandler } from '../utils/http.js';
import { emitirPedido } from '../sockets.js';
import { verificarInterno } from '../../common/middleware/verificarInterno.js';

const router = express.Router();

// GET /internal/pedidos/:id — consulta de un pedido para payment-service
// (necesita el `total` real para crear el cobro).
router.get(
  '/pedidos/:id',
  verificarInterno,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de pedido no válido.' });
    }

    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado.' });

    res.status(200).json(pedido);
  })
);

// POST /internal/pedidos/:id/pagado  { pagoId }
// La llama payment-service al confirmarse el pago. Idempotente: repetirla no
// cambia nada ni reenvía eventos.
router.post(
  '/pedidos/:id/pagado',
  verificarInterno,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de pedido no válido.' });
    }

    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado.' });

    // Stripe cobró un pedido que el cliente o el admin ya cancelaron: no se
    // reactiva; payment-service lo registra para devolver el dinero.
    if (pedido.estado === 'cancelado') {
      return res.status(409).json({ message: 'El pedido está cancelado.', cancelado: true });
    }

    const pagoId = req.body && req.body.pagoId;
    const cambio = pedido.marcarPagado(pagoId);

    if (cambio) {
      await pedido.save();
      emitirPedido(req.app.get('io'), pedido);
    }

    res.status(200).json({ ok: true, repetido: !cambio, pedido });
  })
);

export default router;
