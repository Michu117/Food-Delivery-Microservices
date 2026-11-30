// backend/auth-service/models/Usuario.js
// Modelo único de usuarios del patio de comidas: un solo JWT para los tres roles.
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const usuarioSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    rol: { type: String, enum: ['admin', 'local', 'cliente'], required: true },
    // Solo para el rol 'local': el local que administra.
    restauranteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Local', default: null },
  },
  { timestamps: true }
);

// Nunca devolver el hash de la contraseña en las respuestas.
usuarioSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    return ret;
  },
});

module.exports = mongoose.model('Usuario', usuarioSchema);
