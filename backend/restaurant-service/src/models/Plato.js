// backend/restaurant-service/src/models/Plato.js
// Plato del menú de un local. El precio vive aquí: el pedido SIEMPRE toma el
// precio de este servicio, nunca del cliente (regla del plan).
import mongoose from 'mongoose';

const platoSchema = new mongoose.Schema(
  {
    local: { type: mongoose.Schema.Types.ObjectId, ref: 'Local', required: true, index: true },
    nombre: { type: String, required: true, trim: true },
    descripcion: { type: String, default: '' },
    precio: { type: Number, required: true, min: 0 },
    // Ruta pública de la imagen, p. ej. /uploads/seed-pizza.jpg
    imagen: { type: String, default: '' },
    categoria: { type: String, default: 'Platos' },
    disponible: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Plato', platoSchema);
