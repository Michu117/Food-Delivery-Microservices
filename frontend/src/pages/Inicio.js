// src/pages/Inicio.js
// Portada: los locales del patio de comidas.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { mensajeDe } from '../api';
import { imagenUrl } from '../config';

export default function Inicio() {
  const [locales, setLocales] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    api
      .get('/restaurant/api/locales')
      .then((res) => vivo && setLocales(res.data))
      .catch((err) => vivo && setError(mensajeDe(err)))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <div>
      <section className="portada">
        <h1>¿Qué se te antoja hoy?</h1>
        <p>
          Elige entre los locales del patio, arma un carrito con platos de varios sitios y retíralo
          en el local cuando esté listo.
        </p>
      </section>

      <h2 className="seccion-titulo">Locales</h2>

      {cargando && <p className="text-muted">Cargando locales…</p>}
      {error && <div className="alert alert-danger">{error}</div>}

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
              <Link to={`/locales/${local._id}`} className="btn btn-outline-primary btn-sm">
                Ver menú
              </Link>
            </div>
          </article>
        ))}
      </div>

      {!cargando && !error && locales.length === 0 && (
        <div className="alert alert-light">Todavía no hay locales abiertos.</div>
      )}

      <section className="como-funciona">
        <h2>Así funciona</h2>
        <ol>
          <li>
            <strong>1. Elige tus platos.</strong> Pueden ser de locales distintos: cada local
            recibirá su propio subpedido.
          </li>
          <li>
            <strong>2. Paga.</strong> Con tarjeta (Stripe) o en caja desde el panel del
            administrador.
          </li>
          <li>
            <strong>3. Espera tu turno.</strong> Verás el estado en tiempo real y un aviso
            «Listo para retirar en …».
          </li>
        </ol>
      </section>
    </div>
  );
}
