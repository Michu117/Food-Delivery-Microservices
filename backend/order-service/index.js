// backend/order-service/index.js
// Pedidos del patio de comidas + Socket.IO en tiempo real.
import 'dotenv/config.js';
import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';

import connectDB from './config/db.js';
import pedidosRoutes from './routes/pedidosRoutes.js';
import subpedidosRoutes from './routes/subpedidosRoutes.js';
import internalRoutes from './routes/internalRoutes.js';
import { montarSockets } from './sockets.js';

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((origen) => origen.trim());

const app = express();
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.get('/', (req, res) => {
  res.send('Order Service Running...');
});
app.get('/health', (req, res) => res.send('ok'));

app.use('/api/pedidos', pedidosRoutes);
app.use('/api/subpedidos', subpedidosRoutes);
// Servicio → servicio (x-internal-key). El gateway no la expone.
app.use('/internal', internalRoutes);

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

// Socket.IO comparte el servidor HTTP con Express.
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: allowedOrigins, credentials: true, methods: ['GET', 'POST'] },
});
montarSockets(io);
app.set('io', io);

connectDB();

const PORT = process.env.PORT || 5005;
// Se usa server.listen (no app.listen) para que Socket.IO comparta el puerto.
server.listen(PORT, () => console.log(`🚀 Order Service running on port ${PORT}`));
