// backend/order-service/models/pedidoModel.js
//
// Pedido de un cliente en el patio de comidas. Un pedido agrupa subpedidos,
// uno por local, para que cada cocina trabaje solo con lo suyo.
//
// Los precios NUNCA vienen del cliente: los copió aquí el servicio de locales
// a través de POST /internal/platos/validar.
import mongoose from 'mongoose';

// Estados del pedido, en orden.
// `cancelado` solo es posible mientras el pedido sigue sin pagar.
export const ESTADOS_PEDIDO = ['pendiente_pago', 'pagado', 'completado', 'cancelado'];

// Importes siempre en centavos exactos (evita 26.700000000000003).
export const redondear = (monto) => Math.round(Number(monto) * 100) / 100;

// Estados de cada subpedido, en el orden en que avanza la cocina.
// esperando_pago -> recibido lo decide el pago; el resto, el local.
export const ESTADOS_SUBPEDIDO = ['esperando_pago', 'recibido', 'preparando', 'listo', 'entregado'];

const itemSchema = new mongoose.Schema(
  {
    platoId: { type: String, required: true },
    nombre: { type: String, required: true },
    precio: { type: Number, required: true },
    cantidad: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const subpedidoSchema = new mongoose.Schema(
  {
    localId: { type: String, required: true },
    localNombre: { type: String, required: true },
    items: { type: [itemSchema], default: [] },
    subtotal: { type: Number, required: true },
    estado: { type: String, enum: ESTADOS_SUBPEDIDO, default: 'esperando_pago' },
  },
  { _id: false }
);

const pedidoSchema = new mongoose.Schema(
  {
    // Número correlativo que se reinicia cada día (cola del patio).
    turno: { type: Number, required: true },
    clienteId: { type: String, required: true, index: true },
    clienteNombre: { type: String, required: true },
    subpedidos: { type: [subpedidoSchema], default: [] },
    total: { type: Number, required: true },
    metodoPago: { type: String, enum: ['stripe', 'caja'], required: true },
    estado: { type: String, enum: ESTADOS_PEDIDO, default: 'pendiente_pago' },
    pagoId: { type: String },
  },
  {
    timestamps: { createdAt: 'creadoEn', updatedAt: 'actualizadoEn' },
  }
);

pedidoSchema.index({ 'subpedidos.localId': 1 });

// Pasa el pedido a "pagado" y saca sus subpedidos de "esperando_pago".
// Devuelve false si ya estaba pagado, para que repetir la llamada no haga nada.
pedidoSchema.methods.marcarPagado = function (pagoId) {
  if (this.estado !== 'pendiente_pago') return false;

  this.estado = 'pagado';
  if (pagoId) this.pagoId = String(pagoId);

  for (const sub of this.subpedidos) {
    if (sub.estado === 'esperando_pago') sub.estado = 'recibido';
  }
  return true;
};

// ¿Están todos los subpedidos entregados? Entonces el pedido está completado.
pedidoSchema.methods.estaCompletado = function () {
  return this.subpedidos.length > 0 && this.subpedidos.every((sub) => sub.estado === 'entregado');
};

export default mongoose.model('Pedido', pedidoSchema);
