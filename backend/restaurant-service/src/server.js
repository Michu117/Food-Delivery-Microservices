import 'dotenv/config.js';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';

import localesRoutes from './routes/localesRoutes.js';
import platosRoutes from './routes/platosRoutes.js';
import internalRoutes from './routes/internalRoutes.js';
import { DIR_UPLOADS } from './utils/imagenes.js';

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim());
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.get('/', (req, res) => {
  res.send('Restaurant Service Running...');
});
app.get('/health', (req, res) => res.send('ok'));

// Consulta pública + CRUD de locales (admin) + menú del propio local.
app.use('/api/locales', localesRoutes);
app.use('/api/platos', platosRoutes);
// Servicio → servicio (x-internal-key). El gateway no la expone.
app.use('/internal', internalRoutes);
// Imágenes de locales y platos.
app.use('/uploads', express.static(DIR_UPLOADS));

// 404
app.use((req, res, next) => {
  const error = new Error('Not Found');
  error.status = 404;
  next(error);
});

// Manejador de errores: siempre al final.
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.name === 'MulterError' ? 400 : err.status || 500;
  res.status(status).json({ message: err.message || 'Error interno del servidor.' });
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected – Restaurant Service'))
  .catch((err) => {
    console.error('❌ MongoDB Connection Error:', err);
    process.exit(1);
  });

const PORT = process.env.PORT || 5002;
app.listen(PORT, () => console.log(`🚀 Restaurant Service running on port ${PORT}`));
