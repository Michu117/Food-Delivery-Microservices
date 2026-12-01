// src/api.js
// Cliente HTTP único: añade el JWT a cada petición y unifica los mensajes de
// error que devuelven los servicios ({ message }).
import axios from 'axios';
import { API_URL } from './config';

const api = axios.create({ baseURL: API_URL, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Texto apto para mostrarle al usuario.
export function mensajeDe(error) {
  const datos = error && error.response && error.response.data;
  if (datos) {
    if (Array.isArray(datos.invalidos) && datos.invalidos.length) {
      return datos.message || 'Hay platos que ya no están disponibles.';
    }
    if (datos.message) return datos.message;
    if (datos.error) return datos.error;
  }
  return 'No se pudo contactar con el servidor.';
}

// Código HTTP de la respuesta (0 si ni siquiera llegó).
export const codigoDe = (error) => (error && error.response ? error.response.status : 0);

export default api;
