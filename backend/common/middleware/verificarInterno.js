// backend/common/middleware/verificarInterno.js
//
// Protege las rutas /internal/... que un servicio invoca desde otro.
// Ambos lados comparten INTERNAL_API_KEY y la envían en la cabecera
// x-internal-key. El gateway no expone /internal/ (Fase 8).
const crypto = require('crypto');

function verificarInterno(req, res, next) {
  const esperado = process.env.INTERNAL_API_KEY;

  if (!esperado) {
    return res.status(500).json({ message: 'INTERNAL_API_KEY no está configurada.' });
  }

  const recibido = Buffer.from(String(req.headers['x-internal-key'] || ''));
  const clave = Buffer.from(esperado);
  // Comparación en tiempo constante para no filtrar la longitud del secreto.
  const coincide = recibido.length === clave.length && crypto.timingSafeEqual(recibido, clave);

  if (!coincide) {
    return res.status(403).json({ message: 'Clave interna inválida.' });
  }

  next();
}

exports.verificarInterno = verificarInterno;
