// src/pages/Carrito.js
// Carrito agrupado por local, con el subtotal de cada uno y el total.
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaMinus, FaPlus, FaTrash } from 'react-icons/fa';
import { dinero, imagenUrl } from '../config';
import { useCart } from '../context/CartContext';

export default function Carrito() {
  const { items, porLocal, cambiarCantidad, quitar, total } = useCart();
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <div className="pagina-estrecha text-center">
        <h1>Tu carrito está vacío</h1>
        <p className="text-muted">Añade platos de los locales del patio para empezar.</p>
        <Link to="/" className="btn btn-primary">Ver locales</Link>
      </div>
    );
  }

  return (
    <div>
      <h1>Tu pedido</h1>
      <p className="text-muted">
        Se separará en {porLocal.length} {porLocal.length === 1 ? 'subpedido' : 'subpedidos'}, uno
        por local.
      </p>

      {porLocal.map((grupo) => (
        <section className="grupo-local" key={grupo.localId}>
          <h2>{grupo.localNombre}</h2>
          <ul className="lista-carrito">
            {grupo.items.map((item) => (
              <li key={item.platoId}>
                <div className="carrito-item-imagen">
                  {item.imagen && <img src={imagenUrl(item.imagen)} alt={item.nombre} />}
                </div>
                <div className="carrito-item-datos">
                  <strong>{item.nombre}</strong>
                  <span className="text-muted">{dinero(item.precio)} c/u</span>
                </div>
                <div className="carrito-item-controles">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    aria-label={`Quitar uno de ${item.nombre}`}
                    onClick={() => cambiarCantidad(item.platoId, item.cantidad - 1)}
                  >
                    <FaMinus />
                  </button>
                  <span className="cantidad">{item.cantidad}</span>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    aria-label={`Añadir uno de ${item.nombre}`}
                    onClick={() => cambiarCantidad(item.platoId, item.cantidad + 1)}
                  >
                    <FaPlus />
                  </button>
                </div>
                <strong className="carrito-item-total">{dinero(item.precio * item.cantidad)}</strong>
                <button
                  type="button"
                  className="btn btn-link text-danger carrito-item-borrar"
                  aria-label={`Eliminar ${item.nombre}`}
                  onClick={() => quitar(item.platoId)}
                >
                  <FaTrash />
                </button>
              </li>
            ))}
          </ul>
          <p className="subtotal-local">Subtotal {grupo.localNombre}: <strong>{dinero(grupo.subtotal)}</strong></p>
        </section>
      ))}

      <div className="resumen-pedido">
        <div className="d-flex justify-content-between fs-5">
          <span>Total</span>
          <strong>{dinero(total)}</strong>
        </div>
        <button type="button" className="btn btn-primary btn-lg w-100 mt-3" onClick={() => navigate('/checkout')}>
          Continuar al pago
        </button>
        <Link to="/" className="d-inline-block mt-3">← Seguir comprando</Link>
      </div>
    </div>
  );
}
