// backend/order-service/models/contadorModel.js
//
// Contadores correlativos. El turno del día se incrementa de forma atómica en
// MongoDB, así dos pedidos simultáneos nunca se llevan el mismo número.
import mongoose from 'mongoose';

const contadorSchema = new mongoose.Schema({
  clave: { type: String, required: true, unique: true },
  valor: { type: Number, default: 0 },
});

contadorSchema.statics.siguiente = async function (clave) {
  for (let intento = 0; intento < 3; intento += 1) {
    try {
      const contador = await this.findOneAndUpdate(
        { clave },
        { $inc: { valor: 1 } },
        { upsert: true, new: true }
      );
      return contador.valor;
    } catch (err) {
      // Dos peticiones crean el contador a la vez: se vuelve a intentar.
      if (err.code !== 11000) throw err;
    }
  }
  throw new Error('No se pudo asignar el turno.');
};

export default mongoose.model('Contador', contadorSchema);
