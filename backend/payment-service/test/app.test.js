// Pruebas HTTP de payment-service sin MongoDB ni red: rutas que responden
// antes de tocar la base o Stripe.
const test = require('node:test');
const assert = require('node:assert/strict');
const Stripe = require('stripe');

process.env.JWT_SECRET = 'secreto-de-prueba';
process.env.STRIPE_SECRET_KEY = 'sk_test_solo_para_pruebas';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_pruebas';

const app = require('../app');

let base;
let servidor;
test.before(async () => {
  servidor = app.listen(0);
  await new Promise((r) => servidor.once('listening', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.after(() => servidor.close());

const firmar = (cuerpo, secreto) =>
  Stripe('sk_test_x').webhooks.generateTestHeaderString({ payload: cuerpo, secret: secreto });

const webhook = (cuerpo, firma) =>
  fetch(`${base}/api/payment/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(firma ? { 'stripe-signature': firma } : {}) },
    body: cuerpo,
  });

test('/health responde ok', async () => {
  const r = await fetch(`${base}/health`);
  assert.equal(await r.text(), 'ok');
});

test('crear un cobro sin token -> 401', async () => {
  const r = await fetch(`${base}/api/pagos/intento`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pedidoId: '64b000000000000000000001' }),
  });
  assert.equal(r.status, 401);
});

test('webhook sin firma o con firma de otro secreto -> 400', async () => {
  const cuerpo = JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded', data: { object: {} } });
  assert.equal((await webhook(cuerpo)).status, 400);
  assert.equal((await webhook(cuerpo, firmar(cuerpo, 'whsec_otro'))).status, 400);
});

test('webhook firmado de un tipo que no interesa se acepta y se ignora', async () => {
  const cuerpo = JSON.stringify({ id: 'evt_2', type: 'customer.created', data: { object: {} } });
  const r = await webhook(cuerpo, firmar(cuerpo, process.env.STRIPE_WEBHOOK_SECRET));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { received: true, ignorado: true });
});
