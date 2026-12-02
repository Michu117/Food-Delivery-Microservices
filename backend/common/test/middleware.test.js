// Pruebas de los middlewares compartidos.
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'secreto-de-prueba';
process.env.INTERNAL_API_KEY = 'clave-interna';

const { verificarToken } = require('../middleware/verificarToken.js');
const { verificarInterno } = require('../middleware/verificarInterno.js');

// Ejecuta un middleware y devuelve { status, siguio, req }.
function correr(middleware, headers) {
  const req = { headers };
  const r = { status: 200, siguio: false, req };
  const res = {
    status(codigo) { r.status = codigo; return this; },
    json() { return this; },
  };
  middleware(req, res, () => { r.siguio = true; });
  return r;
}

const token = (payload) => jwt.sign(payload, process.env.JWT_SECRET);

test('verificarToken: sin token -> 401', () => {
  const r = correr(verificarToken(), {});
  assert.equal(r.status, 401);
  assert.equal(r.siguio, false);
});

test('verificarToken: token inválido -> 401', () => {
  const r = correr(verificarToken(), { authorization: 'Bearer basura' });
  assert.equal(r.status, 401);
});

test('verificarToken: rol no permitido -> 403', () => {
  const r = correr(verificarToken(['admin']), { authorization: `Bearer ${token({ id: '1', rol: 'cliente' })}` });
  assert.equal(r.status, 403);
  assert.equal(r.siguio, false);
});

test('verificarToken: rol permitido deja el usuario en req.usuario', () => {
  const r = correr(verificarToken(['local']), {
    authorization: `Bearer ${token({ id: '1', rol: 'local', restauranteId: 'abc' })}`,
  });
  assert.equal(r.siguio, true);
  assert.equal(r.req.usuario.restauranteId, 'abc');
  assert.equal(r.req.user.rol, 'local');
});

test('verificarInterno: clave correcta pasa, incorrecta o ausente -> 403', () => {
  assert.equal(correr(verificarInterno, { 'x-internal-key': 'clave-interna' }).siguio, true);
  assert.equal(correr(verificarInterno, { 'x-internal-key': 'otra' }).status, 403);
  assert.equal(correr(verificarInterno, {}).status, 403);
});
