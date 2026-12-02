// backend/payment-service/routes/webhookRoutes.js
//
// Webhook de Stripe. El cuerpo llega en crudo (express.raw, montado en
// server.js) para poder verificar la firma con STRIPE_WEBHOOK_SECRET.
//
// Flujo de payment_intent.succeeded:
//   1. se verifica la firma,
//   2. se reclama el event.id (idempotencia),
//   3. se avisa a order-service -> el pedido pasa a pagado y sus subpedidos
//      a recibido,
//   4. solo entonces se marca el cobro como pagado.
const express = require('express');
const mongoose = require('mongoose');

const Pago = require('../models/Pago');
const Evento = require('../models/Evento');
const { asyncHandler } = require('../utils/http');
const { stripe } = require('../stripe');

const router = express.Router();

const urlOrder = () => (process.env.ORDER_URL || 'http://order:5005').replace(/\/+$/, '');

const TIPOS = new Set(['payment_intent.succeeded', 'payment_intent.payment_failed']);

// Marca el cobro y, si hace falta, avisa a order-service.
async function procesar(evento) {
  const intento = evento.data.object;
  const pedidoId = intento.metadata && intento.metadata.pedidoId;

  if (!pedidoId || !mongoose.isValidObjectId(pedidoId)) {
    console.warn(`Evento ${evento.id}: sin metadata.pedidoId válido, se ignora.`);
    return;
  }

  const pago = await Pago.findOne({
    $or: [{ pedidoId }, { stripePaymentIntentId: intento.id }],
  });
  if (!pago) {
    // Sin cobro previo no hay nada que actualizar; no se reintenta.
    console.warn(`Evento ${evento.id}: no hay cobro registrado para el pedido ${pedidoId}.`);
    return;
  }

  if (evento.type === 'payment_intent.payment_failed') {
    if (pago.estado !== 'pagado') {
      pago.estado = 'fallido';
      pago.eventoId = evento.id;
      await pago.save();
    }
    return;
  }

  // payment_intent.succeeded: el importe debe coincidir con el del cobro.
  const esperado = Math.round(Number(pago.monto) * 100);
  if (Number(intento.amount) !== esperado) {
    console.error(
      `Evento ${evento.id}: importe ${intento.amount} distinto de ${esperado} céntimos, no se marca como pagado.`
    );
    return;
  }

  // order-service primero: es idempotente, así un reintento no rompe nada.
  const respuesta = await fetch(`${urlOrder()}/internal/pedidos/${pedidoId}/pagado`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-key': process.env.INTERNAL_API_KEY || '',
    },
    body: JSON.stringify({ pagoId: intento.id }),
    signal: AbortSignal.timeout(8000),
  });
  if (respuesta.status === 409) {
    // El pedido se canceló antes de que llegara el pago: Stripe ya cobró, así
    // que se deja constancia para devolver el dinero. No se reintenta.
    console.error(`Evento ${evento.id}: el pedido ${pedidoId} está cancelado; hay que reembolsar ${intento.id}.`);
    pago.estado = 'reembolso_pendiente';
    pago.eventoId = evento.id;
    await pago.save();
    return;
  }
  if (!respuesta.ok) {
    throw new Error(`order-service respondió ${respuesta.status} al marcar el pedido como pagado.`);
  }

  // Y solo después se guarda el cobro.
  if (pago.estado !== 'pagado') {
    pago.estado = 'pagado';
    pago.eventoId = evento.id;
    await pago.save();
  }
}

router.post(
  '/',
  asyncHandler(async (req, res) => {
    let evento;
    try {
      evento = stripe().webhooks.constructEvent(
        req.body,
        req.headers['stripe-signature'],
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      console.error('Firma del webhook no válida:', err.message);
      return res.status(400).json({ error: `Webhook Error: ${err.message}` });
    }

    if (!TIPOS.has(evento.type)) return res.json({ received: true, ignorado: true });

    // Idempotente por event.id: si ya se procesó, no se vuelve a ejecutar.
    try {
      await Evento.create({ eventoId: evento.id, tipo: evento.type });
    } catch (err) {
      if (err.code === 11000) return res.json({ received: true, repetido: true });
      throw err;
    }

    try {
      await procesar(evento);
    } catch (err) {
      // Se libera el evento para que Stripe pueda reintentarlo.
      await Evento.deleteOne({ eventoId: evento.id }).catch(() => {});
      console.error('Error procesando el evento:', err);
      return res.status(500).json({ error: 'Error procesando el evento.' });
    }

    res.json({ received: true });
  })
);

module.exports = router;
