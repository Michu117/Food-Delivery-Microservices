// src/pages/Pedido.js
// "Mi pedido #turno": estado del pedido y de cada subpedido en tiempo real.
// Se actualiza por Socket.IO (sala pedido:<id>) y, mientras siga sin pagar,
// también se refresca cada pocos segundos por si el webhook llega tarde.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import api, { mensajeDe } from '../api';
import { dinero } from '../config';
import useSocket from '../hooks/useSocket';
import PagoTarjeta from '../components/PagoTarjeta';

const ETIQUETAS_SUBPEDIDO = {
  esperando_pago: 'Esperando pago',
  recibido: 'Recibido',
  preparando: 'En preparación',
  listo: 'Listo',
  entregado: 'Entregado',
};

const ETIQUETAS_PEDIDO = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  completado: 'Completado',
  cancelado: 'Cancelado',
};

const CLASE_SUBPEDIDO = {
  esperando_pago: 'secundaria',
  recibido: 'info',
  preparando: 'info',
  listo: 'exito',
  entregado: 'exito',
};

function reloj(turno) {
  return `#${String(turno).padStart(3, '0')}`;
}

export default function Pedido() {
  const { id } = useParams();
  const [pedido, setPedido] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [mostrarPago, setMostrarPago] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [parametros] = useSearchParams();

  const refrescar = useCallback(() => {
    api
      .get(`/order/api/pedidos/${id}`)
      .then((res) => setPedido(res.data))
      .catch((err) => setError(mensajeDe(err)))
      .finally(() => setCargando(false));
  }, [id]);

  useEffect(refrescar, [refrescar]);

  // Tiempo real: la sala la une el propio servidor al conectar.
  useSocket(
    useCallback((actualizado) => {
      if (String(actualizado._id) === id) setPedido(actualizado);
    }, [id]),
    id
  );

  // Respaldo mientras el webhook de Stripe no llegue.
  useEffect(() => {
    if (!pedido || pedido.estado !== 'pendiente_pago') return undefined;
    const relojId = window.setInterval(refrescar, 4000);
    return () => window.clearInterval(relojId);
  }, [pedido, refrescar]);

  const cancelar = async () => {
    if (!window.confirm('¿Cancelar este pedido? No se puede deshacer.')) return;
    setCancelando(true);
    setError('');
    try {
      const res = await api.patch(`/order/api/pedidos/${id}/cancelar`);
      setPedido(res.data);
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setCancelando(false);
    }
  };

  if (cargando) return <p className="text-muted">Cargando tu pedido…</p>;
  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!pedido) return null;

  const pendiente = pedido.estado === 'pendiente_pago';
  const listos = pedido.subpedidos.filter((s) => s.estado === 'listo');

  return (
    <div>
      {parametros.get('creado') && (
        <div className="alert alert-success">
          Pedido creado. {pedido.metodoPago === 'caja'
            ? 'Pasa por la caja del patio para que el administrador lo marque como pagado.'
            : 'Falta completar el pago.'}
        </div>
      )}
      {parametros.get('pagado') && (
        <div className="alert alert-success">Pago recibido. ¡Gracias!</div>
      )}

      <header className="cabecera-pedido">
        <div>
          <span className="turno">{reloj(pedido.turno)}</span>
          <h1>Tu pedido</h1>
        </div>
        <div className="text-end">
          <span className={`etiqueta pedido-${pedido.estado}`}>
            {ETIQUETAS_PEDIDO[pedido.estado] || pedido.estado}
          </span>
          <p className="mb-0 text-muted">
            {pedido.metodoPago === 'stripe' ? 'Pago con tarjeta' : 'Pago en caja'}
          </p>
        </div>
      </header>

      {listos.length > 0 && (
        <div className="alert alert-success aviso-retiro">
          ✅ <strong>Listo para retirar en {listos.map((s) => s.localNombre).join(', ')}</strong>
        </div>
      )}

      {pedido.estado === 'cancelado' && (
        <div className="alert alert-secondary">Este pedido fue cancelado.</div>
      )}

      {pendiente && pedido.metodoPago === 'caja' && (
        <div className="alert alert-warning">
          Este pedido se paga en caja. Cuando el administrador lo marque, verás aquí cómo avanza.
        </div>
      )}

      {pendiente && pedido.metodoPago === 'stripe' && (
        <section className="tarjeta-pago">
          <h2>Completa el pago</h2>
          {!mostrarPago ? (
            <button type="button" className="btn btn-primary" onClick={() => setMostrarPago(true)}>
              Pagar {dinero(pedido.total)} con tarjeta
            </button>
          ) : (
            <PagoTarjeta pedido={pedido} onExito={refrescar} />
          )}
        </section>
      )}

      <h2 className="seccion-titulo">Avance</h2>
      <ol className="timeline">
        {['pendiente_pago', 'pagado', 'completado'].map((estado) => {
          const orden = ['pendiente_pago', 'pagado', 'completado'];
          const alcanzado = orden.indexOf(pedido.estado) >= orden.indexOf(estado);
          return (
            <li key={estado} className={alcanzado ? 'alcanzado' : ''}>
              {ETIQUETAS_PEDIDO[estado]}
            </li>
          );
        })}
      </ol>

      <h2 className="seccion-titulo">Subpedidos</h2>
      <div className="rejilla-subpedidos">
        {pedido.subpedidos.map((sub) => (
          <article className="tarjeta-subpedido" key={sub.localId}>
            <header>
              <h3>{sub.localNombre}</h3>
              <span className={`etiqueta sub-${CLASE_SUBPEDIDO[sub.estado]}`}>
                {ETIQUETAS_SUBPEDIDO[sub.estado] || sub.estado}
              </span>
            </header>
            <ul>
              {sub.items.map((item) => (
                <li key={item.platoId}>
                  <span>{item.cantidad}× {item.nombre}</span>
                  <span>{dinero(item.precio * item.cantidad)}</span>
                </li>
              ))}
            </ul>
            <footer>
              <span>Subtotal</span>
              <strong>{dinero(sub.subtotal)}</strong>
            </footer>
            {sub.estado === 'listo' && (
              <p className="aviso-listo">Listo para retirar en {sub.localNombre}.</p>
            )}
          </article>
        ))}
      </div>

      <div className="d-flex justify-content-between align-items-center mt-4">
        <strong>Total {dinero(pedido.total)}</strong>
        <div className="d-flex gap-2">
          {pendiente && (
            <button
              type="button"
              className="btn btn-outline-danger"
              disabled={cancelando}
              onClick={cancelar}
            >
              {cancelando ? 'Cancelando…' : 'Cancelar pedido'}
            </button>
          )}
          <Link to="/pedidos" className="btn btn-outline-secondary">Ver todos mis pedidos</Link>
        </div>
      </div>
    </div>
  );
}
