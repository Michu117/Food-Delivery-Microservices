// src/pages/Checkout.js
// Último paso: elegir cómo se paga y crear el pedido en order-service.
// El precio SIEMPRE lo calcula el servidor; aquí solo mandamos plato y cantidad.
import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FaCreditCard, FaMoneyBillWave } from 'react-icons/fa';
import api, { mensajeDe } from '../api';
import { dinero } from '../config';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import PagoTarjeta from '../components/PagoTarjeta';

export default function Checkout() {
  const { items, porLocal, total, vaciar } = useCart();
  const { usuario } = useAuth();
  const navigate = useNavigate();

  const [metodo, setMetodo] = useState('stripe');
  const [pedido, setPedido] = useState(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (!usuario) return <Navigate to="/login" replace state={{ desde: '/checkout' }} />;
  if (items.length === 0 && !pedido) return <Navigate to="/carrito" replace />;

  const crearPedido = async () => {
    setError('');
    setEnviando(true);
    try {
      const res = await api.post('/order/api/pedidos', {
        items: items.map((x) => ({ platoId: x.platoId, cantidad: x.cantidad })),
        metodoPago: metodo,
      });
      setPedido(res.data);
      vaciar();
      // En caja no hay nada más que hacer: el admin lo marca pagado.
      if (metodo === 'caja') navigate(`/pedidos/${res.data._id}?creado=1`, { replace: true });
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setEnviando(false);
    }
  };

  const pagoListo = () => navigate(`/pedidos/${pedido._id}?pagado=1`, { replace: true });

  // Al crearse el pedido el carrito ya está vacío (vaciar()), así que mientras
  // se paga el resumen se dibuja con lo que devolvió order-service. Sin esto
  // la sección quedaba en blanco marcando "Total $0.00".
  const grupos = pedido
    ? pedido.subpedidos.map((s) => ({
        id: s.localId,
        nombre: s.localNombre,
        detalle: s.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(', '),
        subtotal: s.subtotal,
      }))
    : porLocal.map((g) => ({
        id: g.localId,
        nombre: g.localNombre,
        detalle: g.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(', '),
        subtotal: g.subtotal,
      }));
  const totalAPagar = pedido ? pedido.total : total;

  return (
    <div className="pagina-estrecha">
      <h1>Confirmar y pagar</h1>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="grupo-local">
        <h2>Resumen</h2>
        {grupos.map((grupo) => (
          <div key={grupo.id} className="linea-resumen">
            <span>{grupo.nombre}</span>
            <span className="text-muted">{grupo.detalle}</span>
            <strong>{dinero(grupo.subtotal)}</strong>
          </div>
        ))}
        <div className="linea-resumen total">
          <span>Total</span>
          <span />
          <strong>{dinero(totalAPagar)}</strong>
        </div>
      </section>

      {!pedido && (
        <>
          <h2 className="mt-4">¿Cómo pagas?</h2>
          <div className="metodos-pago">
            <button
              type="button"
              className={`metodo${metodo === 'stripe' ? ' activo' : ''}`}
              onClick={() => setMetodo('stripe')}
            >
              <FaCreditCard />
              <strong>Tarjeta</strong>
              <span>Se cobra el total real al confirmar.</span>
            </button>
            <button
              type="button"
              className={`metodo${metodo === 'caja' ? ' activo' : ''}`}
              onClick={() => setMetodo('caja')}
            >
              <FaMoneyBillWave />
              <strong>Pagar en caja</strong>
              <span>El administrador del patio lo marca como pagado.</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg w-100 mt-4"
            onClick={crearPedido}
            disabled={enviando}
          >
            {enviando ? 'Creando el pedido…' : 'Realizar pedido'}
          </button>
        </>
      )}

      {pedido && metodo === 'stripe' && (
        <section className="mt-4">
          <h2>Pago con tarjeta</h2>
          <p className="text-muted">
            Pedido <strong>#{String(pedido.turno).padStart(3, '0')}</strong> ·{' '}
            {dinero(pedido.total)}
          </p>
          <PagoTarjeta pedido={pedido} onExito={pagoListo} />
        </section>
      )}

      <Link to="/carrito" className="d-inline-block mt-4">← Volver al carrito</Link>
    </div>
  );
}
