// src/context/AuthContext.js
// Sesión de la aplicación: guarda el JWT que emite auth-service y expone el
// usuario decodificado (payload del token) para proteger rutas por rol.
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import api, { mensajeDe } from '../api';

const AuthContext = createContext(null);

// El payload es { id, nombre, email, rol, restauranteId?, exp }.
function decodificar(token) {
  try {
    const base = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base));
    if (payload.exp && payload.exp * 1000 < Date.now()) return null; // caducado
    return payload;
  } catch {
    return null;
  }
}

const leerToken = () => localStorage.getItem('token') || '';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(leerToken);
  const [usuario, setUsuario] = useState(() => {
    const t = leerToken();
    return t ? decodificar(t) : null;
  });

  const guardar = (nuevoToken) => {
    const payload = decodificar(nuevoToken);
    if (!payload) throw new Error('El token recibido no es válido.');
    localStorage.setItem('token', nuevoToken);
    setToken(nuevoToken);
    setUsuario(payload);
    return payload;
  };

  const entrar = useCallback(async (email, password) => {
    try {
      const res = await api.post('/auth/api/auth/login', { email, password });
      return guardar(res.data.token);
    } catch (err) {
      throw new Error(mensajeDe(err));
    }
  }, []);

  const registrar = useCallback(async (nombre, email, password) => {
    try {
      const res = await api.post('/auth/api/auth/registro', { nombre, email, password });
      return guardar(res.data.token);
    } catch (err) {
      throw new Error(mensajeDe(err));
    }
  }, []);

  const salir = useCallback(() => {
    localStorage.removeItem('token');
    setToken('');
    setUsuario(null);
  }, []);

  const valor = useMemo(
    () => ({ token, usuario, autenticado: !!usuario, entrar, registrar, salir }),
    [token, usuario, entrar, registrar, salir]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
  return contexto;
}

export default AuthContext;
