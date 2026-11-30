// backend/order-service/utils/http.js
// Auxiliares pequeños compartidos por las rutas.

// Express 4 no captura los errores de los manejadores async: esto los deriva
// al middleware de errores del final de index.js.
export const asyncHandler = (manejador) => (req, res, next) =>
  Promise.resolve(manejador(req, res, next)).catch(next);
