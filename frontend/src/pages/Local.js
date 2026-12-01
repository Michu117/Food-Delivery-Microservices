// src/pages/Local.js
// Menú de un local: los platos se agrupan por categoría y se añaden al
// carrito compartido (que puede mezclar platos de varios locales).
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FaPlus } from 'react-icons/fa';
import api, { mensajeDe } from '../api';
import { dinero, imagenUrl } from '../config';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export default function Local() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { agregar, cantidad } = useCart();
  const { usuario } = useAuth();

  const [local, setLocal] = useState(null);
  const [platos, setPlatos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [ultimo, setUltimo] = useState('');

  useEffect(() => {
    let vivo = true;
    Promise.all([
      api.get(`/restaurant/api/locales/${id}`),
      api.get(`/restaurant/api/locales/${id}/platos`),
    ])
      .then(([rLocal, rPlatos]) => {
        if (!vivo) return;
        setLocal(rLocal.data);
        setPlatos(rPlatos.data);
      })
      .catch((err) => vivo && setError(mensajeDe(err)))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, [id]);

  const categorias = useMemo(() => {
    const mapa = new Map();
    for (const plato of platos) {
      const clave = plato.categoria || 'Platos';
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave).push(plato);
    }
    return [...mapa.entries()];
  }, [platos]);

  const anadir = (plato) => {
    if (!local || !local.abierto) return;
    agregar(plato, local);
    setUltimo(plato.nombre);
    window.setTimeout(() => setUltimo(''), 1800);
  };

  if (cargando) return <p className="text-muted">Cargando menú…</p>;
  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!local) return null;

  return (
    <div>
      <nav aria-label="migas">
        <Link to="/" className="enlace-vuelta">← Volver a los locales</Link>
      </nav>

      <header className="cabecera-local">
        {local.logo && <img src={imagenUrl(local.logo)} alt={local.nombre} />}
        <div>
          <h1>{local.nombre}</h1>
          <p>{local.descripcion}</p>
          <span className={`etiqueta ${local.abierto ? 'abierta' : 'cerrada'}`}>
            {local.abierto ? 'Abierto' : 'Cerrado'}
          </span>
        </div>
      </header>

      {!local.abierto && (
        <div className="alert alert-warning">
          Este local está cerrado ahora mismo: no se pueden añadir platos al carrito.
        </div>
      )}

      {categorias.map(([categoria, items]) => (
        <section key={categoria} className="categoria">
          <h2>{categoria}</h2>
          <div className="rejilla-platos">
            {items.map((plato) => (
              <article className={`tarjeta-plato${plato.disponible ? '' : ' agotado'}`} key={plato._id}>
                <div className="tarjeta-plato-imagen">
                  {plato.imagen ? (
                    <img src={imagenUrl(plato.imagen)} alt={plato.nombre} />
                  ) : (
                    <div className="sin-imagen">🍴</div>
                  )}
                  {!plato.disponible && <span className="aviso-cerrado">Agotado</span>}
                </div>
                <div className="tarjeta-plato-cuerpo">
                  <h3>{plato.nombre}</h3>
                  <p>{plato.descripcion}</p>
                  <div className="tarjeta-plato-pie">
                    <strong>{dinero(plato.precio)}</strong>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!plato.disponible || !local.abierto}
                      onClick={() => anadir(plato)}
                    >
                      <FaPlus /> Añadir
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}

      {ultimo && (
        <div className="aviso-anadido" role="status">
          Añadido: {ultimo}
        </div>
      )}

      {cantidad > 0 && (
        <div className="barra-carrito">
          <span>
            {cantidad} {cantidad === 1 ? 'plato' : 'platos'} en el carrito
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(usuario ? '/carrito' : '/login', { state: { desde: '/carrito' } })}
          >
            Ver carrito
          </button>
        </div>
      )}
    </div>
  );
}
