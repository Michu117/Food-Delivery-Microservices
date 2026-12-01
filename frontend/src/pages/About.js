// src/pages/About.js
// El Header y el Footer los pone App.js en todas las rutas.
import React from "react";
import "../styles/about.css";

function About() {
  return (
    <div className="about-container">
      <h1>Acerca del Patio de comidas</h1>
      <p>
        El Patio de comidas reúne varios locales bajo un mismo menú. Quien pide puede mezclar en
        un solo carrito platos de locales distintos: el pedido se separa en <strong>subpedidos</strong>,
        uno por local, y cada cocina trabaja solo con lo suyo.
      </p>
      <p>
        La entrega es siempre por <strong>retiro en el local</strong>, con un número de turno que
        se muestra en pantalla y se actualiza en tiempo real.
      </p>
      <p>
        Se paga con tarjeta (Stripe en modo de prueba) o en caja del patio, que marca el
        administrador.
      </p>
      <p className="text-muted small">
        Proyecto universitario · Unidad 2 · Computación en la Nube.
      </p>
    </div>
  );
}

export default About;
