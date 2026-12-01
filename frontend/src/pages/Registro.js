// src/pages/Registro.js
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import FormularioAuth from '../components/FormularioAuth';

export default function Registro() {
  const { registrar } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (datos) => {
    setError('');
    if (datos.password !== datos.repetir) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setEnviando(true);
    try {
      await registrar(datos.nombre, datos.email, datos.password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="pagina-estrecha">
      <h1>Crear cuenta</h1>
      <FormularioAuth modo="registro" enviando={enviando} error={error} onEnviar={enviar} />
      <p className="mt-3">
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
      <p className="text-muted small">
        El registro solo crea cuentas de <strong>cliente</strong>. Los usuarios de local los da de
        alta el administrador.
      </p>
    </div>
  );
}
