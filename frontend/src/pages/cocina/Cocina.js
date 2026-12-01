// src/pages/cocina/Cocina.js
// Panel del local: sus subpedidos en columnas, con actualización en tiempo real
// (el socket entra solo a la sala local:<id> al conectarse).
import React, { useCallback, useEffect, useState } from 'react';
import api, { mensajeDe } from '../../api';
import { dinero } from '../../config';
import { useAuth } from '../../context/AuthContext';
import useSocket from '../../hooks/useSocket';

const COLUMNAS = [
  { estado: 'recibido', titulo: 'Recibido', accion: 'Empezar', clase: 'col-recibido' },
  { estado: 'preparando', titulo: 'En preparación', accion: 'Marcar listo', clase: 'col-preparando' },
  { estado: 'listo', titulo: 'Listo para retirar', accion: 'Entregado', clase: 'col-listo' },
];

export default function Cocina() {
  const { usuario } = useAuth();
  const [subpedidos, setSubpedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');

  const refrescar = useCallback(() => {
    api
      .get('/order/api/subpedidos/local')
      .then((res) => setSubpedidos(res.data))
      .catch((err) => setError(mensajeDe(err)))
      .finally(() => setCargando(false));
  }, []);

  useEffect(refrescar, [refrescar]);
  useSocket(refrescar);

  const avanzar = async (sub) => {
    const clave = `${sub.pedidoId}-${sub.localId}`;
    setOcupado(clave);
    setError('');
    try {
      await api.patch(`/order/api/pedidos/${sub.pedidoId}/subpedidos/${sub.localId}`);
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setOcupado('');
    }
  };

  if (cargando) return <p className="text-muted">Cargando la cocina…</p>;

  return (
    <div>
      <header className="cabecera-simple">
        <h1>Cocina</h1>
        <p className="text-muted mb-0">Subpedidos pagados de tu local en tiempo real.</p>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="tablero-cocina">
        {COLUMNAS.map((columna) => {
          const tarjetas = subpedidos.filter((s) => s.estado === columna.estado);
          return (
            <section className={`columna-cocina ${columna.clase}`} key={columna.estado}>
              <h2>
                {columna.titulo} <span className="contador">{tarjetas.length}</span>
              </h2>
              {tarjetas.length === 0 && <p className="text-muted small">Sin pedidos.</p>}
              {tarjetas.map((sub) => (
                <article className="tarjeta-cocina" key={`${sub.pedidoId}-${sub.localId}`}>
                  <header>
                    <strong className="turno">#{String(sub.turno).padStart(3, '0')}</strong>
                    <span className="text-muted">{sub.clienteNombre}</span>
                  </header>
                  <ul>
                    {sub.items.map((item) => (
                      <li key={item.platoId}>
                        {item.cantidad}× {item.nombre}
                      </li>
                    ))}
                  </ul>
                  <footer>
                    <span>{dinero(sub.subtotal)}</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={ocupado === `${sub.pedidoId}-${sub.localId}`}
                      onClick={() => avanzar(sub)}
                    >
                      {ocupado === `${sub.pedidoId}-${sub.localId}`
                        ? '…'
                        : `${columna.accion} →`}
                    </button>
                  </footer>
                </article>
              ))}
            </section>
          );
        })}
      </div>

      <p className="text-muted small mt-3">
        Conectado como <strong>{usuario && usuario.nombre}</strong>. Los cambios de los demás
        aparecen solos.
      </p>
    </div>
  );
}
