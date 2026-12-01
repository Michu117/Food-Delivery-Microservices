// src/components/Footer.js
import React from 'react';
import { Link } from 'react-router-dom';

function Footer() {
  return (
    <footer className="patio-footer">
      <div className="patio-footer-interior">
        <div>
          <strong>Patio de comidas</strong>
          <p>Retiro en el local con número de turno.</p>
        </div>
        <nav>
          <Link to="/">Locales</Link>
          <Link to="/about">Acerca de</Link>
          <Link to="/contact">Contacto</Link>
          <Link to="/privacy">Privacidad</Link>
        </nav>
        <p className="patio-footer-nota">
          Proyecto universitario · Unidad 2 · Pago con Stripe en modo de prueba
        </p>
      </div>
    </footer>
  );
}

export default Footer;
