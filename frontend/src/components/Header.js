// src/components/Header.js
// Barra superior con el menú según el rol de la sesión.
import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FaShoppingBasket, FaUserCircle } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

const CLASES = ({ isActive }) => `nav-link${isActive ? ' activo' : ''}`;

function Header() {
  const { usuario, salir } = useAuth();
  const { cantidad } = useCart();
  const navigate = useNavigate();

  const cerrarSesion = () => {
    salir();
    navigate('/');
  };

  const enlaces = () => {
    if (!usuario) {
      return (
        <>
          <NavLink to="/" className={CLASES} end>Locales</NavLink>
          <NavLink to="/login" className={CLASES}>Iniciar sesión</NavLink>
          <NavLink to="/registro" className={`nav-link registro`}>Registrarse</NavLink>
        </>
      );
    }
    if (usuario.rol === 'cliente') {
      return (
        <>
          <NavLink to="/" className={CLASES} end>Locales</NavLink>
          <NavLink to="/pedidos" className={CLASES}>Mis pedidos</NavLink>
          <NavLink to="/carrito" className={CLASES}>
            <FaShoppingBasket /> Carrito
            {cantidad > 0 && <span className="badge-carrito">{cantidad}</span>}
          </NavLink>
        </>
      );
    }
    if (usuario.rol === 'local') {
      return (
        <>
          <NavLink to="/cocina" className={CLASES}>Cocina</NavLink>
          <NavLink to="/mi-menu" className={CLASES}>Mi menú</NavLink>
        </>
      );
    }
    return (
      <>
        <NavLink to="/admin" className={CLASES} end>Panel</NavLink>
        <NavLink to="/admin/locales" className={CLASES}>Locales</NavLink>
        <NavLink to="/" className={CLASES} end>Ver la web</NavLink>
      </>
    );
  };

  return (
    <header className="patio-header">
      <div className="patio-header-interior">
        <Link to="/" className="patio-logo">
          🍽️ Patio de comidas
        </Link>

        <nav className="patio-nav">{enlaces()}</nav>

        <div className="patio-sesion">
          {usuario ? (
            <>
              <span className="patio-usuario" title={usuario.email}>
                <FaUserCircle /> {usuario.nombre}
                <em className={`rol rol-${usuario.rol}`}>{usuario.rol}</em>
              </span>
              <button type="button" className="btn btn-link patio-salir" onClick={cerrarSesion}>
                Salir
              </button>
            </>
          ) : (
            <span className="patio-usuario">Invitado</span>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
