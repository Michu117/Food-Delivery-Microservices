// src/pages/cocina/MenuLocal.js
// El local gestiona su menú: alta, edición y borrado de platos, disponibilidad
// y abrir/cerrar el local.
import React, { useCallback, useEffect, useState } from 'react';
import api, { mensajeDe } from '../../api';
import { dinero, imagenUrl } from '../../config';
import { useAuth } from '../../context/AuthContext';

const VACIO = { nombre: '', descripcion: '', precio: '', categoria: '', imagen: '', disponible: true };

export default function MenuLocal() {
  const { usuario } = useAuth();
  const localId = usuario && usuario.restauranteId;

  const [local, setLocal] = useState(null);
  const [platos, setPlatos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const [formulario, setFormulario] = useState(VACIO);
  const [archivo, setArchivo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const refrescar = useCallback(() => {
    if (!localId) return;
    Promise.all([
      api.get(`/restaurant/api/locales/${localId}`),
      api.get(`/restaurant/api/locales/${localId}/platos`),
    ])
      .then(([rLocal, rPlatos]) => {
        setLocal(rLocal.data);
        setPlatos(rPlatos.data);
      })
      .catch((err) => setError(mensajeDe(err)))
      .finally(() => setCargando(false));
  }, [localId]);

  useEffect(refrescar, [refrescar]);

  if (!localId) {
    return <div className="alert alert-danger">Tu usuario no tiene un local asignado.</div>;
  }
  if (cargando) return <p className="text-muted">Cargando tu menú…</p>;

  const cambiar = (campo) => (e) =>
    setFormulario((prev) => ({
      ...prev,
      [campo]: campo === 'disponible' ? e.target.checked : e.target.value,
    }));

  const abrirFormulario = (plato = null) => {
    setEditando(plato ? plato._id : null);
    setArchivo(null);
    setError('');
    setFormulario(
      plato
        ? {
            nombre: plato.nombre,
            descripcion: plato.descripcion || '',
            precio: String(plato.precio),
            categoria: plato.categoria || '',
            imagen: plato.imagen || '',
            disponible: plato.disponible,
          }
        : VACIO
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const esEdicion = !!editando;
      const ruta = esEdicion
        ? `/restaurant/api/platos/${editando}`
        : `/restaurant/api/locales/${localId}/platos`;

      if (archivo) {
        // Hay archivo nuevo: se manda como multipart.
        const datos = new FormData();
        datos.append('nombre', formulario.nombre);
        datos.append('descripcion', formulario.descripcion);
        datos.append('precio', formulario.precio);
        datos.append('categoria', formulario.categoria);
        datos.append('disponible', String(formulario.disponible));
        datos.append('imagen', archivo);
        if (esEdicion) await api.put(ruta, datos);
        else await api.post(ruta, datos);
      } else {
        const cuerpo = {
          nombre: formulario.nombre,
          descripcion: formulario.descripcion,
          precio: Number(formulario.precio),
          categoria: formulario.categoria,
          disponible: formulario.disponible,
        };
        if (formulario.imagen) cuerpo.imagen = formulario.imagen;
        if (esEdicion) await api.put(ruta, cuerpo);
        else await api.post(ruta, cuerpo);
      }

      setAviso(esEdicion ? 'Plato actualizado.' : 'Plato añadido.');
      setFormulario(VACIO);
      setEditando(null);
      setArchivo(null);
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (plato) => {
    if (!window.confirm(`¿Eliminar "${plato.nombre}"?`)) return;
    setError('');
    try {
      await api.delete(`/restaurant/api/platos/${plato._id}`);
      setAviso('Plato eliminado.');
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  };

  const alternarDisponible = async (plato) => {
    try {
      await api.put(`/restaurant/api/platos/${plato._id}`, { disponible: !plato.disponible });
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  };

  const alternarAbierto = async () => {
    try {
      const res = await api.patch(`/restaurant/api/locales/${localId}/abierto`, {
        abierto: !local.abierto,
      });
      setLocal(res.data);
      setAviso(res.data.abierto ? 'Local abierto.' : 'Local cerrado.');
    } catch (err) {
      setError(mensajeDe(err));
    }
  };

  return (
    <div>
      <header className="cabecera-simple d-flex justify-content-between align-items-start">
        <div>
          <h1>{local.nombre}</h1>
          <p className="text-muted">{local.descripcion}</p>
        </div>
        <button
          type="button"
          className={`btn ${local.abierto ? 'btn-outline-success' : 'btn-success'}`}
          onClick={alternarAbierto}
        >
          {local.abierto ? 'Cerrar el local' : 'Abrir el local'}
        </button>
      </header>

      {aviso && <div className="alert alert-success">{aviso}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <section className="formulario-plato">
        <h2>{editando ? 'Editar plato' : 'Añadir plato'}</h2>
        <form onSubmit={guardar} className="row g-3">
          <div className="col-md-6">
            <label className="form-label" htmlFor="nombre">Nombre *</label>
            <input id="nombre" className="form-control" value={formulario.nombre} onChange={cambiar('nombre')} required />
          </div>
          <div className="col-md-3">
            <label className="form-label" htmlFor="precio">Precio *</label>
            <input id="precio" type="number" step="0.01" min="0" className="form-control" value={formulario.precio} onChange={cambiar('precio')} required />
          </div>
          <div className="col-md-3">
            <label className="form-label" htmlFor="categoria">Categoría</label>
            <input id="categoria" className="form-control" value={formulario.categoria} onChange={cambiar('categoria')} placeholder="Platos, Bebidas…" />
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="descripcion">Descripción</label>
            <textarea id="descripcion" className="form-control" rows="2" value={formulario.descripcion} onChange={cambiar('descripcion')} />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="imagen">Imagen (archivo)</label>
            <input id="imagen" type="file" accept="image/*" className="form-control" onChange={(e) => setArchivo(e.target.files[0] || null)} />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="imagen-url">…o ruta/URL existente</label>
            <input id="imagen-url" className="form-control" value={formulario.imagen} onChange={cambiar('imagen')} placeholder="/uploads/mi-plato.jpg" disabled={!!archivo} />
          </div>
          <div className="col-12 form-check ms-2">
            <input id="disponible" type="checkbox" className="form-check-input" checked={formulario.disponible} onChange={cambiar('disponible')} />
            <label className="form-check-label" htmlFor="disponible">Disponible a la venta</label>
          </div>
          <div className="col-12 d-flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={guardando}>
              {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Añadir plato'}
            </button>
            {editando && (
              <button type="button" className="btn btn-outline-secondary" onClick={() => abrirFormulario()}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      <h2 className="seccion-titulo">Menú ({platos.length})</h2>
      <div className="tabla-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Plato</th>
              <th>Categoría</th>
              <th className="text-end">Precio</th>
              <th>Disponible</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {platos.map((plato) => (
              <tr key={plato._id} className={plato.disponible ? '' : 'table-secondary'}>
                <td>
                  <div className="d-flex align-items-center gap-2">
                    {plato.imagen && (
                      <img src={imagenUrl(plato.imagen)} alt="" className="miniatura" />
                    )}
                    <div>
                      <strong>{plato.nombre}</strong>
                      <div className="text-muted small">{plato.descripcion}</div>
                    </div>
                  </div>
                </td>
                <td>{plato.categoria}</td>
                <td className="text-end">{dinero(plato.precio)}</td>
                <td>
                  <div className="form-check form-switch">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      checked={plato.disponible}
                      onChange={() => alternarDisponible(plato)}
                      aria-label={`Disponibilidad de ${plato.nombre}`}
                    />
                  </div>
                </td>
                <td className="text-end text-nowrap">
                  <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => abrirFormulario(plato)}>
                    Editar
                  </button>
                  <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => borrar(plato)}>
                    Borrar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
