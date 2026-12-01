// src/pages/ContactAndFeedback.js
// El Header y el Footer los pone App.js en todas las rutas.
// Los formularios son demostrativos: no hay backend de mensajería en la Unidad 2.
import React, { useState } from "react";
import "../styles/contactFeedback.css";
import { FaUser, FaEnvelope, FaCommentDots, FaStar } from "react-icons/fa";

function ContactAndFeedback() {
  const [aviso, setAviso] = useState("");

  // Sin backend detrás: evitamos que la página se recargue y avisamos al usuario.
  const enviar = (mensaje) => (e) => {
    e.preventDefault();
    e.target.reset();
    setAviso(mensaje);
  };

  return (
    <div className="contact-feedback-page">
      <section className="contact-feedback-hero-section">
        <h1>Contanos qué te pareció</h1>
        <p>
          Escribinos con cualquier duda o sugerencia sobre el patio de comidas. Leemos todos los
          mensajes.
        </p>
      </section>

      {aviso && (
        <div className="alert alert-success" role="status">
          {aviso}
        </div>
      )}

      <div className="contact-feedback-content-container">
        <section className="contact-feedback-section">
          <h2>Contacto</h2>
          <form onSubmit={enviar("¡Gracias! Recibimos tu mensaje y te responderemos a la brevedad.")}>
            <div className="contact-feedback-form-group">
              <label htmlFor="name" className="contact-feedback-label"><FaUser /> Nombre:</label>
              <input type="text" id="name" name="name" placeholder="Tu nombre" required className="contact-feedback-input" />
            </div>

            <div className="contact-feedback-form-group">
              <label htmlFor="email" className="contact-feedback-label"><FaEnvelope /> Correo:</label>
              <input type="email" id="email" name="email" placeholder="tu@correo.com" required className="contact-feedback-input" />
            </div>

            <div className="contact-feedback-form-group">
              <label htmlFor="message" className="contact-feedback-label"><FaCommentDots /> Mensaje:</label>
              <textarea id="message" name="message" placeholder="Tu mensaje" required className="contact-feedback-textarea" />
            </div>

            <button type="submit" className="contact-feedback-button">Enviar mensaje</button>
          </form>
        </section>

        <section className="feedback-section">
          <h2>Opinión</h2>
          <form onSubmit={enviar("¡Gracias por calificar la experiencia del patio!")}>
            <div className="contact-feedback-form-group">
              <label htmlFor="rating" className="contact-feedback-label"><FaStar /> Calificación:</label>
              <select id="rating" name="rating" required className="contact-feedback-select">
                <option value="">Elige una opción…</option>
                <option value="1">1 - Mala</option>
                <option value="2">2 - Regular</option>
                <option value="3">3 - Buena</option>
                <option value="4">4 - Muy buena</option>
                <option value="5">5 - Excelente</option>
              </select>
            </div>

            <div className="contact-feedback-form-group">
              <label htmlFor="feedback" className="contact-feedback-label"><FaCommentDots /> Comentario:</label>
              <textarea id="feedback" name="feedback" placeholder="Contanos más" required className="contact-feedback-textarea" />
            </div>

            <button type="submit" className="contact-feedback-button">Enviar opinión</button>
          </form>
        </section>
      </div>
    </div>
  );
}

export default ContactAndFeedback;
