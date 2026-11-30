// backend/common/middleware/verificarToken.js
//
// Middleware compartido por todos los servicios: valida el JWT que emite
// auth-service y, si se le indican roles, exige que el usuario tenga uno de ellos.
//
//   const { verificarToken } = require('../../common/middleware/verificarToken.js');
//   router.get('/ruta', verificarToken(), handler);            // cualquier rol
//   router.post('/ruta', verificarToken(['admin']), handler);  // solo admin
//
// El payload del token es { id, nombre, email, rol, restauranteId? } y queda
// disponible en req.usuario (y también en req.user, por compatibilidad con el
// código existente de los servicios).
const jwt = require('jsonwebtoken');

function verificarToken(rolesPermitidos = []) {
  return (req, res, next) => {
    const authorization = req.headers.authorization || '';
    const [esquema, token] = authorization.split(' ');

    if (esquema !== 'Bearer' || !token) {
      return res.status(401).json({ message: 'Token no proporcionado.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ message: 'Token inválido o expirado.' });
    }

    if (rolesPermitidos.length > 0 && !rolesPermitidos.includes(payload.rol)) {
      return res.status(403).json({ message: 'No tienes permiso para esta operación.' });
    }

    req.usuario = payload;
    req.user = payload;
    next();
  };
}

exports.verificarToken = verificarToken;
