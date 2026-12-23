// src/pages/Login.js
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import FormularioAuth from '../components/FormularioAuth';

const DESTINO = { admin: '/admin', local: '/cocina', cliente: '/' };

export default function Login() {
  const { entrar } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (datos) => {
    setError('');
    setEnviando(true);
    try {
      const usuario = await entrar(datos.email, datos.password);
      const desde = location.state && location.state.desde;
      navigate(desde || DESTINO[usuario.rol] || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="pagina-estrecha">
      <h1>Iniciar sesión</h1>
      <FormularioAuth modo="login" enviando={enviando} error={error} onEnviar={enviar} />
      <p className="mt-3">
        ¿No tienes cuenta? <Link to="/registro">Regístrate</Link>
      </p>
    </div>
  );
}
