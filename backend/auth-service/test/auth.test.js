// Pruebas del controlador de auth sin base de datos: se sustituyen los
// métodos del modelo Usuario por dobles en memoria.
const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'secreto-de-prueba';

const Usuario = require('../models/Usuario');
const auth = require('../controllers/authController');

const usuarios = [];
Usuario.exists = async ({ email }) => usuarios.some((u) => u.email === email);
Usuario.create = async (datos) => {
  const u = { _id: String(usuarios.length + 1), ...datos };
  usuarios.push(u);
  return u;
};
Usuario.findOne = async ({ email }) => usuarios.find((u) => u.email === email) || null;

function llamar(handler, body) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      json(datos) { resolve({ status: this.statusCode, datos }); return this; },
    };
    handler({ body }, res, reject);
  });
}

test('registro ignora el rol enviado y crea siempre un cliente', async () => {
  const r = await llamar(auth.registro, { nombre: 'Ana', email: 'ANA@demo.com', password: 'secreto1', rol: 'admin' });
  assert.equal(r.status, 201);
  assert.equal(r.datos.usuario.rol, 'cliente');
  assert.equal(r.datos.usuario.email, 'ana@demo.com');
  const payload = jwt.verify(r.datos.token, process.env.JWT_SECRET);
  assert.deepEqual(
    { nombre: payload.nombre, email: payload.email, rol: payload.rol },
    { nombre: 'Ana', email: 'ana@demo.com', rol: 'cliente' }
  );
  assert.ok(!('restauranteId' in payload));
});

test('registro con email repetido -> 409 y contraseña corta -> 400', async () => {
  assert.equal((await llamar(auth.registro, { nombre: 'Ana', email: 'ana@demo.com', password: 'secreto1' })).status, 409);
  assert.equal((await llamar(auth.registro, { nombre: 'Bo', email: 'bo@demo.com', password: '123' })).status, 400);
});

test('login de un local incluye restauranteId en el token', async () => {
  usuarios.push({
    _id: '99', nombre: 'Cocina', email: 'local@demo.com', rol: 'local',
    restauranteId: 'local-1', passwordHash: await bcrypt.hash('secreto1', 4),
  });
  const r = await llamar(auth.login, { email: 'local@demo.com', password: 'secreto1' });
  assert.equal(r.status, 200);
  assert.equal(jwt.verify(r.datos.token, process.env.JWT_SECRET).restauranteId, 'local-1');
});

test('login con contraseña incorrecta -> 401', async () => {
  assert.equal((await llamar(auth.login, { email: 'local@demo.com', password: 'otra' })).status, 401);
});
