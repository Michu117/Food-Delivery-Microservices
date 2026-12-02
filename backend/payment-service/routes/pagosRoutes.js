// backend/payment-service/routes/pagosRoutes.js
// Cobros con Stripe. El importe siempre lo manda order-service (total real).
const express = require('express');
const mongoose = require('mongoose');

const Pago = require('../models/Pago');
const { asyncHandler } = require('../utils/http');
const { stripe } = require('../stripe');
const { verificarToken } = require('../../common/middleware/verificarToken.js');

const router = express.Router();

// URL de order-service. Se lee en tiempo de ejecución para que funcione igual
// con las variables de Compose y con un .env local.
const urlOrder = () => (process.env.ORDER_URL || 'http://order:5005').replace(/\/+$/, '');

// Consulta el pedido (y su total real) por la vía interna de order-service.
async function consultarPedido(pedidoId) {
  let respuesta;
  try {
    respuesta = await fetch(`${urlOrder()}/internal/pedidos/${pedidoId}`, {
      headers: { 'x-internal-key': process.env.INTERNAL_API_KEY || '' },
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error('No se pudo contactar con order-service:', err.message);
    return { error: 502, mensaje: 'No se pudo consultar el pedido.' };
  }

  if (respuesta.status === 404) return { error: 404, mensaje: 'Pedido no encontrado.' };
  if (!respuesta.ok) return { error: 502, mensaje: 'No se pudo consultar el pedido.' };

  return { pedido: await respuesta.json() };
}

const respuestaDe = (pago) => ({
  clientSecret: pago.stripeClientSecret,
  pagoId: pago._id,
  monto: pago.monto,
  moneda: pago.moneda,
});

// POST /api/pagos/intento — { pedidoId } -> { clientSecret, pagoId, monto, moneda }
//
// Crea (o reutiliza) el PaymentIntent con el TOTAL REAL del pedido en céntimos
// y metadata.pedidoId, para que el webhook sepa a qué pedido pertenece.
router.post(
  '/intento',
  verificarToken(['cliente']),
  asyncHandler(async (req, res) => {
    const { pedidoId } = req.body || {};
    if (typeof pedidoId !== 'string' || !mongoose.isValidObjectId(pedidoId)) {
      return res.status(400).json({ message: 'pedidoId no válido.' });
    }

    // 1) El pedido (con su total) vive en order-service.
    const consulta = await consultarPedido(pedidoId);
    if (consulta.error) return res.status(consulta.error).json({ message: consulta.mensaje });
    const pedido = consulta.pedido;

    if (String(pedido.clienteId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Este pedido no te pertenece.' });
    }
    if (pedido.metodoPago !== 'stripe') {
      return res.status(409).json({ message: 'Este pedido se paga en caja.' });
    }
    if (pedido.estado === 'cancelado') {
      return res.status(409).json({ message: 'El pedido está cancelado.' });
    }
    if (pedido.estado !== 'pendiente_pago') {
      return res.status(409).json({ message: 'El pedido ya está pagado.' });
    }

    // 2) Importe real: total del pedido pasado a céntimos.
    const centavos = Math.round(Number(pedido.total) * 100);
    if (!Number.isFinite(centavos) || centavos <= 0) {
      return res.status(400).json({ message: 'El pedido no tiene un importe válido.' });
    }

    // 3) Si ya hay un cobro en marcha, se reutiliza en vez de duplicarlo.
    const existente = await Pago.findOne({ pedidoId });
    if (existente) {
      if (existente.estado === 'pagado') {
        return res.status(409).json({ message: 'El pedido ya está pagado.' });
      }
      if (existente.stripeClientSecret) {
        return res.status(200).json(respuestaDe(existente));
      }
    }

    const moneda = (existente && existente.moneda) || 'usd';

    // 4) PaymentIntent con el importe real.
    const intento = await stripe().paymentIntents.create({
      amount: centavos,
      currency: moneda,
      metadata: { pedidoId },
    });

    let pago;
    try {
      pago = await Pago.create({
        pedidoId,
        monto: centavos / 100,
        moneda,
        estado: 'pendiente',
        stripePaymentIntentId: intento.id,
        stripeClientSecret: intento.client_secret,
        clienteEmail: req.user.email,
      });
    } catch (err) {
      // Otra petición creó el cobro al mismo tiempo: se devuelve el suyo.
      if (err.code === 11000) {
        const ya = await Pago.findOne({ pedidoId });
        if (ya && ya.stripeClientSecret) return res.status(200).json(respuestaDe(ya));
        return res.status(409).json({ message: 'Ya existe un cobro para este pedido.' });
      }
      throw err;
    }

    res.status(201).json(respuestaDe(pago));
  })
);

module.exports = router;
