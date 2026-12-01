// src/pages/admin/Usuarios.js
// El admin da de alta a las cocinas (usuarios rol `local`) de cada local.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { mensajeDe } from '../../api';

const VACIO = { nombre: '', email: '', password: '', restauranteId: '' };

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState([]);
  const [locales, setLocales] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [formulario, setFormulario] = useState(VACIO);
  const [guardando, setGuardando] = useState(false);

  const refrescar = useCallback(() => {
    Promise.all([
      api.get('/auth/api/auth/usuarios', { params: { rol: 'local' } }),
      api.get('/restaurant/api/locales'),
    ])
      .then(([rUsuarios, rLocales]) => {
        setUsuarios(rUsuarios.data);
        setLocales(rLocales.data);
      })
      .catch((err) => setError(mensajeDe(err)))
      .finally(() => setCargando(false));
  }, []);

  useEffect(refrescar, [refrescar]);

  const cambiar = (campo) => (e) => setFormulario((p) => ({ ...p, [campo]: e.target.value }));

  const nombreDeLocal = (id) => {
    const local = locales.find((l) => l._id === id);
    return local ? local.nombre : id;
  };

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    setAviso('');
    setGuardando(true);
    try {
      await api.post('/auth/api/auth/usuarios', formulario);
      setAviso(`Usuario de cocina "${formulario.email}" creado.`);
      setFormulario(VACIO);
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div>
      <header className="cabecera-simple d-flex justify-content-between align-items-center">
        <div>
          <h1>Usuarios de locales</h1>
          <p className="text-muted mb-0">Cocinas con acceso al panel de pedido y al menú.</p>
        </div>
        <nav className="nav-admin">
          <Link to="/admin" className="btn btn-outline-primary btn-sm">Pedidos</Link>
          <Link to="/admin/locales" className="btn btn-outline-primary btn-sm">Locales</Link>
          <Link to="/admin/usuarios" className="btn btn-outline-primary btn-sm active">Usuarios</Link>
        </nav>
      </header>

      {aviso && <div className="alert alert-success">{aviso}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <section className="formulario-plato">
        <h2>Crear usuario de cocina</h2>
        <form onSubmit={crear} className="row g-3">
          <div className="col-md-3">
            <label className="form-label" htmlFor="unombre">Nombre *</label>
            <input id="unombre" className="form-control" value={formulario.nombre} onChange={cambiar('nombre')} required />
          </div>
          <div className="col-md-3">
            <label className="form-label" htmlFor="uemail">Correo *</label>
            <input id="uemail" type="email" className="form-control" value={formulario.email} onChange={cambiar('email')} required />
          </div>
          <div className="col-md-2">
            <label className="form-label" htmlFor="upassword">Contraseña *</label>
            <input id="upassword" type="password" className="form-control" value={formulario.password} onChange={cambiar('password')} minLength={6} required />
          </div>
          <div className="col-md-3">
            <label className="form-label" htmlFor="ulocal">Local *</label>
            <select id="ulocal" className="form-select" value={formulario.restauranteId} onChange={cambiar('restauranteId')} required>
              <option value="">Elige un local…</option>
              {locales.map((l) => (
                <option key={l._id} value={l._id}>{l.nombre}</option>
              ))}
            </select>
          </div>
          <div className="col-md-1 d-flex align-items-end">
            <button type="submit" className="btn btn-primary w-100" disabled={guardando}>
              {guardando ? '…' : 'Crear'}
            </button>
          </div>
        </form>
        <p className="text-muted small mt-2">
          ¿Falta un local? Créalo primero en <Link to="/admin/locales">Locales</Link>.
        </p>
      </section>

      <h2 className="seccion-titulo">Cocinas ({usuarios.length})</h2>
      {cargando && <p className="text-muted">Cargando…</p>}
      {!cargando && usuarios.length === 0 && (
        <div className="alert alert-light">Todavía no hay usuarios de cocina.</div>
      )}
      {usuarios.length > 0 && (
        <div className="tabla-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Local</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td>{u.nombre}</td>
                  <td className="text-muted">{u.email}</td>
                  <td>{u.restauranteId ? nombreDeLocal(u.restauranteId) : <em className="text-muted">sin local</em>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
