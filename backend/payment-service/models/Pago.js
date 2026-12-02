// backend/payment-service/models/Pago.js
//
// Cobro de un pedido con Stripe. El importe SIEMPRE sale del `total` del
// pedido (order-service), nunca de lo que mande el navegador.
const mongoose = require('mongoose');

const pagoSchema = new mongoose.Schema(
  {
    // Referencia al pedido en order-service (una fila por pedido).
    pedidoId: { type: String, required: true, unique: true },
    // Importe en unidades mayores (44.8), no en céntimos.
    monto: { type: Number, required: true },
    moneda: { type: String, default: 'usd' },
    estado: { type: String, enum: ['pendiente', 'pagado', 'fallido', 'reembolso_pendiente'], default: 'pendiente' },
    // PaymentIntent de Stripe. El client_secret solo se devuelve al cliente.
    stripePaymentIntentId: { type: String, unique: true, sparse: true },
    stripeClientSecret: { type: String },
    // Último evento de Stripe procesado (idempotencia adicional).
    eventoId: { type: String },
    clienteEmail: { type: String },
  },
  { timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' } }
);

module.exports = mongoose.model('Pago', pagoSchema);
