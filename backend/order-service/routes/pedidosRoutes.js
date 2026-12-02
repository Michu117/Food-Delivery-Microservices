// backend/order-service/routes/pedidosRoutes.js
// Pedidos del patio de comidas: el cliente crea, el local cocina y el admin cobra.
import express from 'express';
import mongoose from 'mongoose';

import Pedido, { ESTADOS_SUBPEDIDO, redondear } from '../models/pedidoModel.js';
import Contador from '../models/contadorModel.js';
import { asyncHandler } from '../utils/http.js';
import { emitirPedido } from '../sockets.js';
import { verificarToken } from '../../common/middleware/verificarToken.js';

const router = express.Router();

// URL del servicio de locales. Se lee en tiempo de ejecución para que funcione
// igual con las variables de Compose y con un .env local.
const urlLocales = () => (process.env.RESTAURANT_URL || 'http://restaurant:5002').replace(/\/+$/, '');

// Clave del contador: un turno por día, en fecha local.
const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ------------------------------------------------------------- consultas

// Pedidos del cliente que hace la petición.
router.get(
  '/mios',
  verificarToken(['cliente']),
  asyncHandler(async (req, res) => {
    const pedidos = await Pedido.find({ clienteId: String(req.user.id) }).sort({ creadoEn: -1 });
    res.status(200).json(pedidos);
  })
);

// Pedidos del día (o de una fecha concreta) para el panel del admin.
router.get(
  '/',
  verificarToken(['admin']),
  asyncHandler(async (req, res) => {
    const filtro = {};

    if (req.query.fecha) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha)) {
        return res.status(400).json({ message: 'fecha debe tener el formato YYYY-MM-DD.' });
      }
      const inicio = new Date(`${req.query.fecha}T00:00:00`);
      const fin = new Date(`${req.query.fecha}T23:59:59.999`);
      if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) {
        return res.status(400).json({ message: 'fecha no válida.' });
      }
      filtro.creadoEn = { $gte: inicio, $lte: fin };
    }

    const pedidos = await Pedido.find(filtro).sort({ creadoEn: -1 });
    res.status(200).json(pedidos);
  })
);

// Un pedido concreto: solo su dueño o el admin.
router.get(
  '/:id',
  verificarToken(['cliente', 'admin']),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de pedido no válido.' });
    }

    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado.' });

    if (req.user.rol !== 'admin' && String(pedido.clienteId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Este pedido no te pertenece.' });
    }

    res.status(200).json(pedido);
  })
);

// ----------------------------------------------------------------- alta

// POST /api/pedidos — el cliente manda [{ platoId, cantidad }] y el precio lo
// pone el servicio de locales; lo que traiga el cliente se ignora.
router.post(
  '/',
  verificarToken(['cliente']),
  asyncHandler(async (req, res) => {
    const { items, metodoPago } = req.body || {};

    if (!['stripe', 'caja'].includes(metodoPago)) {
      return res.status(400).json({ message: 'metodoPago debe ser "stripe" o "caja".' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Se necesita al menos un plato en items.' });
    }

    // Comprobamos la forma y juntamos las cantidades del mismo plato.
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

    if (invalidos.length > 0) {
      return res.status(400).json({ message: 'Items inválidos.', invalidos });
    }

    // Preguntamos los precios reales al servicio de locales.
    const aValidar = [...cantidades].map(([platoId, cantidad]) => ({ platoId, cantidad }));

    let respuesta;
    try {
      respuesta = await fetch(`${urlLocales()}/internal/platos/validar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-key': process.env.INTERNAL_API_KEY || '',
        },
        body: JSON.stringify({ items: aValidar }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      console.error('No se pudo contactar con el servicio de locales:', err.message);
      return res
        .status(502)
        .json({ message: 'No se pudo validar el pedido con el servicio de locales.' });
    }

    const validados = await respuesta.json().catch(() => null);
    if (!respuesta.ok) {
      // Se reenvía tal cual: el validador explica qué plato falló y por qué.
      return res
        .status(respuesta.status || 502)
        .json(validados || { message: 'No se pudo validar el pedido.' });
    }

    // Agrupamos por local y calculamos subtotales con los precios reales.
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

    const pedido = await Pedido.create({
      turno: await Contador.siguiente(`pedidos:${hoy()}`),
      clienteId: String(req.user.id),
      clienteNombre: req.user.nombre,
      subpedidos: [...porLocal.values()],
      total,
      metodoPago,
      estado: 'pendiente_pago',
    });

    emitirPedido(req.app.get('io'), pedido);
    res.status(201).json(pedido);
  })
);

// ------------------------------------------------------------ cobro en caja

// El admin cobra en caja: el pedido pasa a pagado y sus subpedidos a recibido.
router.patch(
  '/:id/pago-caja',
  verificarToken(['admin']),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de pedido no válido.' });
    }

    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado.' });

    if (pedido.estado === 'cancelado') {
      return res.status(409).json({ message: 'El pedido está cancelado.' });
    }

    // Idempotente: si ya estaba pagado, se devuelve igual.
    if (!pedido.marcarPagado()) return res.status(200).json(pedido);

    await pedido.save();
    emitirPedido(req.app.get('io'), pedido);
    res.status(200).json(pedido);
  })
);

// ------------------------------------------------------------- cancelación

// El cliente (dueño) o el admin cancelan un pedido que aún no se pagó. Los
// subpedidos se quedan en esperando_pago: las cocinas nunca los llegan a ver.
router.patch(
  '/:id/cancelar',
  verificarToken(['cliente', 'admin']),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de pedido no válido.' });
    }

    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado.' });

    if (req.user.rol !== 'admin' && String(pedido.clienteId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Este pedido no te pertenece.' });
    }

    // Idempotente.
    if (pedido.estado === 'cancelado') return res.status(200).json(pedido);

    if (pedido.estado !== 'pendiente_pago') {
      return res.status(409).json({ message: 'El pedido ya está pagado y no se puede cancelar.' });
    }

    pedido.estado = 'cancelado';
    await pedido.save();
    emitirPedido(req.app.get('io'), pedido);
    res.status(200).json(pedido);
  })
);

// --------------------------------------------------------- avance en cocina

// El local avanza su subpedido un paso. Cuando todos están entregados, el
// pedido queda completado.
router.patch(
  '/:id/subpedidos/:localId',
  verificarToken(['local']),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Id de pedido no válido.' });
    }

    const localId = String(req.user.restauranteId || '');
    if (!localId || localId !== String(req.params.localId)) {
      return res.status(403).json({ message: 'No puedes avanzar subpedidos de otro local.' });
    }

    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).json({ message: 'Pedido no encontrado.' });

    const subpedido = pedido.subpedidos.find((sub) => String(sub.localId) === localId);
    if (!subpedido) {
      return res.status(404).json({ message: 'Este pedido no tiene un subpedido para tu local.' });
    }

    if (subpedido.estado === 'esperando_pago') {
      return res.status(409).json({ message: 'El pedido todavía no está pagado.' });
    }

    const posicion = ESTADOS_SUBPEDIDO.indexOf(subpedido.estado);
    if (posicion === -1 || posicion === ESTADOS_SUBPEDIDO.length - 1) {
      return res.status(409).json({ message: 'El subpedido ya está entregado.' });
    }

    subpedido.estado = ESTADOS_SUBPEDIDO[posicion + 1];
    if (pedido.estaCompletado()) pedido.estado = 'completado';

    await pedido.save();
    emitirPedido(req.app.get('io'), pedido);
    res.status(200).json(pedido);
  })
);

export default router;
