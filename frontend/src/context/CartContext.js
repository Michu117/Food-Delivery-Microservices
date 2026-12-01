// src/context/CartContext.js
// Carrito compartido. Cada plato guarda también su local, de modo que el
// checkout pueda agrupar el pedido en subpedidos por local.
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const CLAVE = 'carrito';

const leer = () => {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE) || '[]');
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
};

export function CartProvider({ children }) {
  const [items, setItems] = useState(leer);

  useEffect(() => {
    localStorage.setItem(CLAVE, JSON.stringify(items));
  }, [items]);

  const agregar = (plato, local) =>
    setItems((prev) => {
      const posicion = prev.findIndex((x) => x.platoId === plato._id);
      if (posicion === -1) {
        return [
          ...prev,
          {
            platoId: plato._id,
            nombre: plato.nombre,
            precio: plato.precio,
            imagen: plato.imagen,
            localId: local._id,
            localNombre: local.nombre,
            cantidad: 1,
          },
        ];
      }
      const copia = [...prev];
      copia[posicion] = { ...copia[posicion], cantidad: copia[posicion].cantidad + 1 };
      return copia;
    });

  const cambiarCantidad = (platoId, cantidad) =>
    setItems((prev) =>
      cantidad < 1
        ? prev.filter((x) => x.platoId !== platoId)
        : prev.map((x) => (x.platoId === platoId ? { ...x, cantidad } : x))
    );

  const quitar = (platoId) => setItems((prev) => prev.filter((x) => x.platoId !== platoId));

  const vaciar = () => setItems([]);

  // Agrupado por local: es lo que se muestra en el carrito y lo que manda
  // order-service para crear un subpedido por local.
  const porLocal = useMemo(() => {
    const grupos = new Map();
    for (const item of items) {
      if (!grupos.has(item.localId)) {
        grupos.set(item.localId, { localId: item.localId, localNombre: item.localNombre, items: [], subtotal: 0 });
      }
      const grupo = grupos.get(item.localId);
      grupo.items.push(item);
      grupo.subtotal += item.precio * item.cantidad;
    }
    return [...grupos.values()];
  }, [items]);

  const total = items.reduce((suma, x) => suma + x.precio * x.cantidad, 0);
  const cantidad = items.reduce((suma, x) => suma + x.cantidad, 0);

  const valor = useMemo(
    () => ({ items, agregar, cambiarCantidad, quitar, vaciar, porLocal, total, cantidad }),
    [items, porLocal, total, cantidad]
  );

  return <CartContext.Provider value={valor}>{children}</CartContext.Provider>;
}

export function useCart() {
  const contexto = useContext(CartContext);
  if (!contexto) throw new Error('useCart debe usarse dentro de <CartProvider>.');
  return contexto;
}

export default CartContext;
