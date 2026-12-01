// src/pages/admin/Locales.js
// El admin gestiona los locales del patio: alta, edición, apertura y borrado.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { mensajeDe } from '../../api';
import { imagenUrl } from '../../config';

const VACIO = { nombre: '', descripcion: '' };

export default function Locales() {
  const [locales, setLocales] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const [formulario, setFormulario] = useState(VACIO);
  const [logo, setLogo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const refrescar = useCallback(() => {
    api
      .get('/restaurant/api/locales')
      .then((res) => setLocales(res.data))
      .catch((err) => setError(mensajeDe(err)))
      .finally(() => setCargando(false));
  }, []);

  useEffect(refrescar, [refrescar]);

  const cambiar = (campo) => (e) => setFormulario((p) => ({ ...p, [campo]: e.target.value }));

  const abrirFormulario = (local = null) => {
    setEditando(local ? local._id : null);
    setLogo(null);
    setError('');
    setFormulario(local ? { nombre: local.nombre, descripcion: local.descripcion || '' } : VACIO);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      if (logo) {
        const datos = new FormData();
        datos.append('nombre', formulario.nombre);
        datos.append('descripcion', formulario.descripcion);
        datos.append('logo', logo);
        if (editando) await api.put(`/restaurant/api/locales/${editando}`, datos);
        else await api.post('/restaurant/api/locales', datos);
      } else if (editando) {
        await api.put(`/restaurant/api/locales/${editando}`, formulario);
      } else {
        await api.post('/restaurant/api/locales', formulario);
      }
      setAviso(editando ? 'Local actualizado.' : 'Local creado.');
      setFormulario(VACIO);
      setEditando(null);
      setLogo(null);
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (local) => {
    if (!window.confirm(`¿Eliminar "${local.nombre}" y todo su menú?`)) return;
    try {
      await api.delete(`/restaurant/api/locales/${local._id}`);
      setAviso('Local eliminado.');
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  };

  const alternarAbierto = async (local) => {
    try {
      await api.patch(`/restaurant/api/locales/${local._id}/abierto`, { abierto: !local.abierto });
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  };

  return (
    <div>
      <header className="cabecera-simple d-flex justify-content-between align-items-center">
        <div>
          <h1>Locales</h1>
          <p className="text-muted mb-0">{locales.length} locales en el patio.</p>
        </div>
        <nav className="nav-admin">
          <Link to="/admin" className="btn btn-outline-primary btn-sm">Pedidos</Link>
          <Link to="/admin/locales" className="btn btn-outline-primary btn-sm active">Locales</Link>
          <Link to="/admin/usuarios" className="btn btn-outline-primary btn-sm">Usuarios</Link>
        </nav>
      </header>

      {aviso && <div className="alert alert-success">{aviso}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <section className="formulario-plato">
        <h2>{editando ? 'Editar local' : 'Crear local'}</h2>
        <form onSubmit={guardar} className="row g-3">
          <div className="col-md-5">
            <label className="form-label" htmlFor="lnombre">Nombre *</label>
            <input id="lnombre" className="form-control" value={formulario.nombre} onChange={cambiar('nombre')} required />
          </div>
          <div className="col-md-5">
            <label className="form-label" htmlFor="ldescripcion">Descripción</label>
            <input id="ldescripcion" className="form-control" value={formulario.descripcion} onChange={cambiar('descripcion')} />
          </div>
          <div className="col-md-2">
            <label className="form-label" htmlFor="llogo">Logo</label>
            <input id="llogo" type="file" accept="image/*" className="form-control form-control-sm" onChange={(e) => setLogo(e.target.files[0] || null)} />
          </div>
          <div className="col-12 d-flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={guardando}>
              {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear local'}
            </button>
            {editando && (
              <button type="button" className="btn btn-outline-secondary" onClick={() => abrirFormulario()}>
                Cancelar
              </button>
            )}
          </div>
        </form>
        <p className="text-muted small mt-2">
          El usuario de cocina del local se crea después en <Link to="/admin/usuarios">Usuarios</Link>.
        </p>
      </section>

      <h2 className="seccion-titulo">Lista</h2>
      {cargando && <p className="text-muted">Cargando…</p>}
      <div className="rejilla-locales">
        {locales.map((local) => (
          <article className={`tarjeta-local${local.abierto ? '' : ' cerrado'}`} key={local._id}>
            <div className="tarjeta-local-imagen">
              {local.logo ? (
                <img src={imagenUrl(local.logo)} alt={local.nombre} />
              ) : (
                <div className="sin-imagen">🍽️</div>
              )}
              {!local.abierto && <span className="aviso-cerrado">Cerrado</span>}
            </div>
            <div className="tarjeta-local-cuerpo">
              <h3>{local.nombre}</h3>
              <p>{local.descripcion}</p>
              <div className="d-flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => alternarAbierto(local)}>
                  {local.abierto ? 'Cerrar' : 'Abrir'}
                </button>
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => abrirFormulario(local)}>
                  Editar
                </button>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => borrar(local)}>
                  Borrar
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
