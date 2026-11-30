// backend/restaurant-service/src/models/Local.js
// Un "local" del patio de comidas: solo datos del negocio, sin datos de login
// (los usuarios viven en auth-service, modelo Usuario).
import mongoose from 'mongoose';

const localSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true, trim: true },
    descripcion: { type: String, default: '' },
    // Ruta pública de la imagen, p. ej. /uploads/seed-pizzeria-logo.jpg
    logo: { type: String, default: '' },
    abierto: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Local', localSchema);
