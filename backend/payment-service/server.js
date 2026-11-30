// backend/payment-service/server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const pagosRoutes = require('./routes/pagosRoutes');
const webhookRoutes = require('./routes/webhookRoutes');

const app = express();

// Orígenes permitidos (separados por coma). En Azure: URL de Static Web Apps.
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((origen) => origen.trim());
app.use(cors({ origin: allowedOrigins }));

// El webhook necesita el cuerpo crudo para verificar la firma de Stripe:
// se monta ANTES del parser JSON.
app.use('/api/payment/webhook', express.raw({ type: 'application/json' }), webhookRoutes);

app.use(express.json());

app.get('/', (req, res) => res.send('Payment Service Running...'));

// Cobros con Stripe (el importe sale del total del pedido).
app.use('/api/pagos', pagosRoutes);

// 404
app.use((req, res, next) => {
  const error = new Error('Not Found');
  error.status = 404;
  next(error);
});

// Manejador de errores: siempre al final.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Error interno del servidor.' });
});

connectDB();

const PORT = process.env.PORT || 5004;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`🚀 Payment Service running on port ${PORT}`));
}

module.exports = app;
