// backend/restaurant-service/src/utils/http.js
// Auxiliares pequeños compartidos por las rutas del servicio de locales.

// Express 4 no captura los errores de los manejadores async: esto los deriva
// al middleware de errores que está al final de la cadena en server.js.
export const asyncHandler = (manejador) => (req, res, next) =>
  Promise.resolve(manejador(req, res, next)).catch(next);

// Un usuario 'local' solo puede modificar su propio restauranteId; el 'admin'
// puede modificar cualquier local.
export function puedeEditarLocal(req, localId) {
  if (!req.user) return false;
  if (req.user.rol === 'admin') return true;
  return Boolean(req.user.restauranteId) && String(req.user.restauranteId) === String(localId);
}

// Convierte booleanos que llegan como string (multipart) a booleano real.
// Devuelve null si no se puede interpretar.
export function aBooleano(valor) {
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'string') {
    const v = valor.trim().toLowerCase();
    if (v === 'true') return true;
    if (v === 'false') return false;
  }
  return null;
}
