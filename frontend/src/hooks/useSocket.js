// src/hooks/useSocket.js
// Socket.IO contra order-service a través del gateway (path /order/socket.io/).
// El socket se autentica con el mismo JWT que el resto de la API.
//
//   useSocket(pedido)        -> recibe `pedido:actualizado` de SU SALA:
//                               el cliente se suscribe a pedido:<id>, el local
//                               y el admin ya entran en la suya al conectar.
import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { API_URL, SOCKET_PATH } from '../config';
import { useAuth } from '../context/AuthContext';

export default function useSocket(alCambiar, pedidoId) {
  const { token } = useAuth();
  const ref = useRef(alCambiar);
  ref.current = alCambiar;

  useEffect(() => {
    if (!token) return undefined;

    const socket = io(API_URL, { path: SOCKET_PATH, auth: { token } });

    socket.on('connect', () => {
      if (pedidoId) socket.emit('suscribir', pedidoId);
    });
    socket.on('pedido:actualizado', (pedido) => {
      if (ref.current) ref.current(pedido);
    });

    return () => {
      socket.disconnect();
    };
  }, [token, pedidoId]);
}
