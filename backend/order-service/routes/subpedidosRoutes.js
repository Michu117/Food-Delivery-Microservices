// backend/order-service/routes/subpedidosRoutes.js
// Lo que ve la cocina de un local: sus subpedidos, ya pagados.
import express from 'express';

import Pedido from '../models/pedidoModel.js';
import { asyncHandler } from '../utils/http.js';
import { verificarToken } from '../../common/middleware/verificarToken.js';

const router = express.Router();

// GET /api/subpedidos/local — subpedidos de SU local que ya pasaron por caja.
router.get(
  '/local',
  verificarToken(['local']),
  asyncHandler(async (req, res) => {
    const localId = String(req.user.restauranteId || '');
    if (!localId) {
      return res.status(400).json({ message: 'Tu usuario no tiene un local asignado.' });
    }

    const pedidos = await Pedido.find({
      subpedidos: { $elemMatch: { localId, estado: { $ne: 'esperando_pago' } } },
    });

    // Aplanamos: la cocina solo quiere sus tarjetas, en orden de cola.
    const subpedidos = [];

    for (const pedido of pedidos) {
      for (const sub of pedido.subpedidos) {
        if (String(sub.localId) !== localId || sub.estado === 'esperando_pago') continue;

        subpedidos.push({
          pedidoId: String(pedido._id),
          turno: pedido.turno,
          clienteNombre: pedido.clienteNombre,
          metodoPago: pedido.metodoPago,
          pedidoEstado: pedido.estado,
          creadoEn: pedido.creadoEn,
          localId: sub.localId,
          localNombre: sub.localNombre,
          items: sub.items,
          subtotal: sub.subtotal,
          estado: sub.estado,
        });
      }
    }

    subpedidos.sort((a, b) => a.turno - b.turno || new Date(a.creadoEn) - new Date(b.creadoEn));
    res.status(200).json(subpedidos);
  })
);

export default router;
