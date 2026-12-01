// src/config.js
//
// Todas las llamadas pasan por el gateway (Nginx), que reparte por prefijo:
//   /auth/...  /restaurant/...  /order/...  /payment/...
// Así no queda ninguna URL del backend escrita a mano en las páginas.
export const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8080';

export const AUTH_URL = `${API_URL}/auth`;
export const RESTAURANT_URL = `${API_URL}/restaurant`;
export const ORDER_URL = `${API_URL}/order`;
export const PAYMENT_URL = `${API_URL}/payment`;

// Socket.IO vive en order-service y el gateway lo publica en /order/socket.io/.
export const SOCKET_PATH = '/order/socket.io/';

// Clave publicable de Stripe (pk_test_...): es pública por diseño y se incrusta
// en el JavaScript del navegador. La inyecta el build (REACT_APP_*).
export const STRIPE_PUBLISHABLE_KEY = process.env.REACT_APP_STRIPE_PUBLISHABLE_KEY || '';

// Las imágenes de locales y platos las guarda restaurant-service en /uploads/...:
// para mostrarlas hay que pasarlas por el prefijo /restaurant del gateway.
export const imagenUrl = (ruta) => (ruta ? `${RESTAURANT_URL}${ruta}` : '');

// Formato de dinero en español (sin decimales de más).
export const dinero = (n) => `$${Number(n || 0).toFixed(2)}`;
