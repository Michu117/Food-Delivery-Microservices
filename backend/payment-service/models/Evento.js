// backend/payment-service/models/Evento.js
//
// Eventos de Stripe ya procesados. La clave única hace que repetir la
// entrega del mismo evento no vuelva a ejecutar nada (idempotencia por
// event.id). Si el procesado falla, se borra el registro para que Stripe
// pueda reintentar.
const mongoose = require('mongoose');

const eventoSchema = new mongoose.Schema({
  eventoId: { type: String, required: true, unique: true },
  tipo: { type: String, required: true },
  procesadoEn: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Evento', eventoSchema);
