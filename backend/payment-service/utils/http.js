// backend/payment-service/utils/http.js
// Auxiliares pequeños compartidos por las rutas.

// Express 4 no captura los errores de los manejadores async: esto los deriva
// al middleware de errores del final de server.js.
const asyncHandler = (manejador) => (req, res, next) =>
  Promise.resolve(manejador(req, res, next)).catch(next);

module.exports = { asyncHandler };
