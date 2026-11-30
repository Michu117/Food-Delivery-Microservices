// backend/order-service/sockets.js
//
// Socket.IO con salas:
//   pedido:<id>  -> el cliente que mira su pedido
//   local:<id>   -> la cocina de ese local
//   admin        -> el panel de administración
//
// En cada cambio de un pedido se emite `pedido:actualizado` a quien toca.
// El socket se autentica con el mismo JWT que emite auth-service.
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Pedido from './models/pedidoModel.js';

export const SALA_ADMIN = 'admin';
export const salaPedido = (id) => `pedido:${id}`;
export const salaLocal = (id) => `local:${id}`;

// El token puede venir en handshake.auth.token o handshake.query.token.
function tokenDe(handshake) {
  const token = (handshake.auth && handshake.auth.token) || (handshake.query && handshake.query.token);
  return Array.isArray(token) ? token[0] : token;
}

export function montarSockets(io) {
  io.use((socket, next) => {
    const token = tokenDe(socket.handshake);
    if (!token) return next(new Error('Falta el token.'));
    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      return next();
    } catch {
      return next(new Error('Token inválido o expirado.'));
    }
  });

  io.on('connection', (socket) => {
    const usuario = socket.user || {};

    if (usuario.rol === 'admin') socket.join(SALA_ADMIN);
    if (usuario.rol === 'local' && usuario.restauranteId) {
      socket.join(salaLocal(usuario.restauranteId));
    }

    // El cliente se suscribe a su pedido; solo si es el dueño.
    socket.on('suscribir', async (pedidoId) => {
      try {
        if (typeof pedidoId !== 'string' || !mongoose.isValidObjectId(pedidoId)) return;

        if (usuario.rol === 'admin') {
          socket.join(salaPedido(pedidoId));
          return;
        }
        if (usuario.rol !== 'cliente') return;

        const pedido = await Pedido.findById(pedidoId).select('clienteId');
        if (pedido && String(pedido.clienteId) === String(usuario.id)) {
          socket.join(salaPedido(pedidoId));
        }
      } catch (err) {
        console.error('Error al suscribirse a un pedido:', err);
      }
    });
  });
}

// Avisa al cliente, a las cocinas involucradas y al admin de un cambio.
export function emitirPedido(io, pedido) {
  if (!io || !pedido) return;

  const salas = [SALA_ADMIN, salaPedido(pedido._id)];
  for (const sub of pedido.subpedidos) {
    // Las cocinas solo reciben pedidos que ya pasaron por la caja.
    if (sub.estado !== 'esperando_pago') salas.push(salaLocal(sub.localId));
  }

  io.to(salas).emit('pedido:actualizado', pedido.toObject ? pedido.toObject() : pedido);
}
