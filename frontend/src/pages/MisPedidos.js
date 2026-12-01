// src/pages/MisPedidos.js
// Listado de los pedidos del cliente, del más reciente al más antiguo.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { mensajeDe } from '../api';
import { dinero } from '../config';

const ETIQUETAS = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  completado: 'Completado',
  cancelado: 'Cancelado',
};

export default function MisPedidos() {
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    api
      .get('/order/api/pedidos/mios')
      .then((res) => vivo && setPedidos(res.data))
      .catch((err) => vivo && setError(mensajeDe(err)))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, []);

  if (cargando) return <p className="text-muted">Cargando tus pedidos…</p>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  if (pedidos.length === 0) {
    return (
      <div className="pagina-estrecha text-center">
        <h1>Tus pedidos</h1>
        <p className="text-muted">Todavía no has hecho ningún pedido.</p>
        <Link to="/" className="btn btn-primary">Ver locales</Link>
      </div>
    );
  }

  return (
    <div>
      <h1>Tus pedidos</h1>
      <ul className="lista-pedidos">
        {pedidos.map((pedido) => (
          <li key={pedido._id}>
            <Link to={`/pedidos/${pedido._id}`} className="fila-pedido">
              <span className="turno">#{String(pedido.turno).padStart(3, '0')}</span>
              <span className="text-muted">
                {new Date(pedido.creadoEn).toLocaleString('es-ES', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span className="text-muted">
                {pedido.subpedidos.length} {pedido.subpedidos.length === 1 ? 'local' : 'locales'}
              </span>
              <span className={`etiqueta pedido-${pedido.estado}`}>
                {ETIQUETAS[pedido.estado] || pedido.estado}
              </span>
              <strong>{dinero(pedido.total)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
