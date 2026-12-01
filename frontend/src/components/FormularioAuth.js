// src/components/FormularioAuth.js
// Formulario compartido por /login y /registro.
import React, { useState } from 'react';

const CAMPOS_LOGIN = [
  { id: 'email', etiqueta: 'Correo electrónico', tipo: 'email' },
  { id: 'password', etiqueta: 'Contraseña', tipo: 'password' },
];

const CAMPOS_REGISTRO = [
  { id: 'nombre', etiqueta: 'Nombre completo', tipo: 'text' },
  { id: 'email', etiqueta: 'Correo electrónico', tipo: 'email' },
  { id: 'password', etiqueta: 'Contraseña', tipo: 'password' },
  { id: 'repetir', etiqueta: 'Repite la contraseña', tipo: 'password' },
];

export default function FormularioAuth({ modo, enviando, error, onEnviar }) {
  const campos = modo === 'login' ? CAMPOS_LOGIN : CAMPOS_REGISTRO;
  const [datos, setDatos] = useState(() =>
    Object.fromEntries(campos.map((c) => [c.id, '']))
  );

  const cambiar = (id) => (e) => setDatos((prev) => ({ ...prev, [id]: e.target.value }));

  const enviar = (e) => {
    e.preventDefault();
    onEnviar(datos);
  };

  return (
    <form onSubmit={enviar} className="formulario">
      {error && <div className="alert alert-danger">{error}</div>}

      {campos.map((campo) => (
        <div className="mb-3" key={campo.id}>
          <label className="form-label" htmlFor={campo.id}>
            {campo.etiqueta}
          </label>
          <input
            id={campo.id}
            name={campo.id}
            type={campo.tipo}
            className="form-control"
            value={datos[campo.id]}
            onChange={cambiar(campo.id)}
            required
            autoComplete={
              campo.id === 'password' || campo.id === 'repetir' ? 'new-password' : 'on'
            }
          />
        </div>
      ))}

      <button type="submit" className="btn btn-primary w-100" disabled={enviando}>
        {enviando ? 'Un momento…' : modo === 'login' ? 'Entrar' : 'Crear cuenta'}
      </button>
    </form>
  );
}
