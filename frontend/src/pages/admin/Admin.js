// src/pages/admin/Admin.js
// Panel del administrador: pedidos del día, total vendido y cobro en caja.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaCashRegister } from 'react-icons/fa';
import api, { mensajeDe } from '../../api';
import { dinero } from '../../config';
import useSocket from '../../hooks/useSocket';

const ETIQUETAS = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  completado: 'Completado',
  cancelado: 'Cancelado',
};

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function Admin() {
  const [fecha, setFecha] = useState(hoy);
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');

  const refrescar = useCallback(() => {
    api
      .get('/order/api/pedidos', { params: { fecha } })
      .then((res) => setPedidos(res.data))
      .catch((err) => setError(mensajeDe(err)))
      .finally(() => setCargando(false));
  }, [fecha]);

  useEffect(() => setCargando(true), [fecha]);
  useEffect(refrescar, [refrescar]);
  useSocket(refrescar);

  const cobrarEnCaja = async (pedido) => {
    setOcupado(pedido._id);
    setError('');
    try {
      await api.patch(`/order/api/pedidos/${pedido._id}/pago-caja`);
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setOcupado('');
    }
  };

  const cancelar = async (pedido) => {
    if (!window.confirm(`¿Cancelar el pedido #${String(pedido.turno).padStart(3, '0')}?`)) return;
    setOcupado(pedido._id);
    setError('');
    try {
      await api.patch(`/order/api/pedidos/${pedido._id}/cancelar`);
      refrescar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setOcupado('');
    }
  };

  // Solo cuenta lo que ya pasó por caja o está completado.
  const vendido = pedidos
    .filter((p) => p.estado === 'pagado' || p.estado === 'completado')
    .reduce((suma, p) => suma + p.total, 0);
  const pendientes = pedidos.filter((p) => p.estado === 'pendiente_pago');

  return (
    <div>
      <header className="cabecera-simple d-flex justify-content-between align-items-center">
        <div>
          <h1>Panel del patio</h1>
          <p className="text-muted mb-0">Pedidos del día y cobros en caja.</p>
        </div>
        <nav className="nav-admin">
          <Link to="/admin" className="btn btn-outline-primary btn-sm">Pedidos</Link>
          <Link to="/admin/locales" className="btn btn-outline-primary btn-sm">Locales</Link>
          <Link to="/admin/usuarios" className="btn btn-outline-primary btn-sm">Usuarios</Link>
        </nav>
      </header>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="tarjeta-dato">
            <span>Total vendido</span>
            <strong>{dinero(vendido)}</strong>
          </div>
        </div>
        <div className="col-md-4">
          <div className="tarjeta-dato">
            <span>Pedidos</span>
            <strong>{pedidos.length}</strong>
          </div>
        </div>
        <div className="col-md-4">
          <div className="tarjeta-dato">
            <span>Sin pagar</span>
            <strong>{pendientes.length}</strong>
          </div>
        </div>
      </div>

      <div className="d-flex align-items-center gap-2 mb-3">
        <label htmlFor="fecha" className="form-label mb-0">Fecha</label>
        <input
          id="fecha"
          type="date"
          className="form-control form-control-sm w-auto"
          value={fecha}
          onChange={(e) => setFecha(e.target.value || hoy())}
        />
        {fecha !== hoy() && (
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setFecha(hoy())}>
            Volver a hoy
          </button>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {cargando && <p className="text-muted">Cargando pedidos…</p>}

      {!cargando && pedidos.length === 0 && (
        <div className="alert alert-light">No hay pedidos el {fecha}.</div>
      )}

      {pedidos.length > 0 && (
        <div className="tabla-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Turno</th>
                <th>Hora</th>
                <th>Cliente</th>
                <th>Locales</th>
                <th>Pago</th>
                <th className="text-end">Total</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pedidos.map((pedido) => (
                <tr key={pedido._id}>
                  <td>
                    <Link to={`/pedidos/${pedido._id}`}>
                      #{String(pedido.turno).padStart(3, '0')}
                    </Link>
                  </td>
                  <td className="text-muted">
                    {new Date(pedido.creadoEn).toLocaleTimeString('es-ES', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td>{pedido.clienteNombre}</td>
                  <td className="text-muted small">
                    {pedido.subpedidos.map((s) => s.localNombre).join(', ')}
                  </td>
                  <td>{pedido.metodoPago === 'stripe' ? 'Tarjeta' : 'Caja'}</td>
                  <td className="text-end">{dinero(pedido.total)}</td>
                  <td>
                    <span className={`etiqueta pedido-${pedido.estado}`}>
                      {ETIQUETAS[pedido.estado] || pedido.estado}
                    </span>
                  </td>
                  <td className="text-end">
                    {pedido.estado === 'pendiente_pago' && (
                      <div className="d-inline-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          disabled={ocupado === pedido._id}
                          onClick={() => cobrarEnCaja(pedido)}
                        >
                          <FaCashRegister />{' '}
                          {ocupado === pedido._id ? '…' : 'Cobrar en caja'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          disabled={ocupado === pedido._id}
                          onClick={() => cancelar(pedido)}
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
