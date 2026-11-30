// backend/payment-service/stripe.js
// Cliente de Stripe, creado una sola vez.
const Stripe = require('stripe');

let cliente = null;

// Si la clave sigue siendo la del entorno (placeholder), se responde con un
// error claro en vez de fallar dentro de la API de Stripe.
function stripe() {
  if (cliente) return cliente;

  const clave = process.env.STRIPE_SECRET_KEY || '';
  if (!clave || clave.includes('placeholder') || clave.includes('tu_clave')) {
    const error = new Error('Falta STRIPE_SECRET_KEY: no se puede crear el cobro.');
    error.status = 503;
    throw error;
  }

  cliente = Stripe(clave);
  return cliente;
}

module.exports = { stripe };
