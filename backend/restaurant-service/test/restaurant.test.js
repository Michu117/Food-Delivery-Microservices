// Pruebas de la lógica pura del servicio de locales.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uploads-'));
process.env.UPLOADS_DIR = dir;

const { validarPlatos } = await import('../src/utils/validarPlatos.js');
const { puedeEditarLocal, aBooleano } = await import('../src/utils/http.js');
const { guardarImagen } = await import('../src/utils/imagenes.js');

const ID = {
  pizza: '64b000000000000000000001',
  jugo: '64b000000000000000000002',
  agotado: '64b000000000000000000003',
  cerrado: '64b000000000000000000004',
  noExiste: '64b000000000000000000009',
};
const napoli = { _id: 'L1', nombre: 'Pizzería Napoli', abierto: true };
const porId = new Map([
  [ID.pizza, { nombre: 'Pizza', precio: 8.9, disponible: true, local: napoli }],
  [ID.jugo, { nombre: 'Jugo', precio: 1.5, disponible: true, local: { _id: 'L2', nombre: 'Jugos', abierto: true } }],
  [ID.agotado, { nombre: 'Lasagna', precio: 9, disponible: false, local: napoli }],
  [ID.cerrado, { nombre: 'Seco', precio: 6, disponible: true, local: { _id: 'L3', nombre: 'Cerrado', abierto: false } }],
]);

test('el validador devuelve el precio de la base, no el recibido', () => {
  const { resultado, invalidos } = validarPlatos(
    [{ platoId: ID.pizza, cantidad: 2, precio: 0.01 }, { platoId: ID.jugo, cantidad: 1 }],
    porId
  );
  assert.deepEqual(invalidos, []);
  assert.deepEqual(resultado.map((r) => [r.precio, r.localId, r.localNombre]), [
    [8.9, 'L1', 'Pizzería Napoli'],
    [1.5, 'L2', 'Jugos'],
  ]);
});

test('el validador rechaza inexistentes, agotados, locales cerrados y cantidades malas', () => {
  const { invalidos } = validarPlatos(
    [
      { platoId: ID.noExiste, cantidad: 1 },
      { platoId: ID.agotado, cantidad: 1 },
      { platoId: ID.cerrado, cantidad: 1 },
      { platoId: ID.pizza, cantidad: 0 },
      { platoId: 'no-es-un-id', cantidad: 1 },
    ],
    porId
  );
  assert.deepEqual(invalidos.map((i) => i.motivo), [
    'plato_inexistente', 'no_disponible', 'local_cerrado', 'cantidad_invalida', 'plato_inexistente',
  ]);
});

test('un local solo edita lo suyo; el admin edita todo', () => {
  assert.equal(puedeEditarLocal({ user: { rol: 'local', restauranteId: 'L1' } }, 'L1'), true);
  assert.equal(puedeEditarLocal({ user: { rol: 'local', restauranteId: 'L1' } }, 'L2'), false);
  assert.equal(puedeEditarLocal({ user: { rol: 'admin' } }, 'L2'), true);
  assert.equal(puedeEditarLocal({ user: { rol: 'cliente' } }, 'L1'), false);
});

test('aBooleano interpreta los valores de un formulario multipart', () => {
  assert.equal(aBooleano('true'), true);
  assert.equal(aBooleano(' FALSE '), false);
  assert.equal(aBooleano('quizás'), null);
});

test('guardarImagen escribe en UPLOADS_DIR y devuelve la ruta pública', async () => {
  assert.equal(await guardarImagen(undefined), null);
  const ruta = await guardarImagen({ buffer: Buffer.from('x'), originalname: 'foto.PNG', mimetype: 'image/png' });
  assert.match(ruta, /^\/uploads\/\d+-[0-9a-f]{12}\.png$/);
  assert.equal(await fs.readFile(path.join(dir, path.basename(ruta)), 'utf8'), 'x');
  await fs.rm(dir, { recursive: true, force: true });
});
