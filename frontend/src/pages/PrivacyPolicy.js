// src/pages/PrivacyPolicy.js
// El Header y el Footer los pone App.js en todas las rutas.
import React from "react";
import "../styles/privacy.css";

function PrivacyPolicy() {
  return (
    <div className="privacy-container">
      <h1>Política de privacidad</h1>
      <p>
        Este es un proyecto académico: los datos se usan solo para demostrar el funcionamiento
        del sistema y no se comparten con terceros.
      </p>
      <p>
        Se guarda tu nombre, tu correo y el historial de tus pedidos para poder mostrarte su
        estado. Las contraseñas se almacenan cifradas y nunca en texto plano.
      </p>
      <p>
        Los pagos se procesan con Stripe en <strong>modo de prueba</strong>: no se cobra nada de
        verdad y los datos de tarjeta no llegan a nuestros servidores.
      </p>
      <p>
        Para eliminar tus datos escribe a través de la página de{" "}
        <a href="/contact">contacto</a>.
      </p>
    </div>
  );
}

export default PrivacyPolicy;
