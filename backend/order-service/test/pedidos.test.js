// Pruebas del cálculo del pedido (agrupación por local y total).
import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparCantidades, armarSubpedidos, redondear } from '../utils/pedidos.js';

test('se juntan cantidades del mismo plato y se ignora el precio del cliente', () => {
  const { cantidades, invalidos } = agruparCantidades([
    { platoId: 'a', cantidad: 1, precio: 0.01 },
    { platoId: 'a', cantidad: 2 },
    { platoId: 'b', cantidad: 1 },
  ]);
  assert.deepEqual(invalidos, []);
  assert.deepEqual([...cantidades], [['a', 3], ['b', 1]]);
});

test('ítems mal formados se rechazan', () => {
  const { invalidos } = agruparCantidades([{ platoId: '', cantidad: 1 }, { platoId: 'x', cantidad: 1.5 }]);
  assert.deepEqual(invalidos.map((i) => i.motivo), ['plato_inexistente', 'cantidad_invalida']);
});

test('pedido de 2 locales -> 2 subpedidos con subtotales y total redondeados', () => {
  const validados = [
    { platoId: 'a', nombre: 'Pizza', precio: 8.9, localId: 'L1', localNombre: 'Napoli' },
    { platoId: 'b', nombre: 'Jugo', precio: 1.1, localId: 'L2', localNombre: 'Jugos' },
    { platoId: 'c', nombre: 'Lasagna', precio: 9.5, localId: 'L1', localNombre: 'Napoli' },
  ];
  const { subpedidos, total } = armarSubpedidos(validados, new Map([['a', 3], ['b', 3], ['c', 1]]));

  assert.equal(subpedidos.length, 2);
  assert.deepEqual(subpedidos.map((s) => [s.localNombre, s.items.length, s.subtotal]), [
    ['Napoli', 2, 36.2],
    ['Jugos', 1, 3.3],
  ]);
  assert.equal(total, 39.5);
  // Sin redondear, 8.9 * 3 da 26.700000000000003.
  assert.equal(redondear(8.9 * 3), 26.7);
});
