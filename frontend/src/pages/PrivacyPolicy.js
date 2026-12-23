// src/pages/PrivacyPolicy.js
// El Header y el Footer los pone App.js en todas las rutas.
import React from "react";
import "../styles/privacy.css";

function PrivacyPolicy() {
  return (
    <div className="privacy-container">
      <h1>Política de privacidad</h1>
      <p>
        Usamos tus datos solo para gestionar tus pedidos y no los compartimos con terceros.
      </p>
      <p>
        Se guarda tu nombre, tu correo y el historial de tus pedidos para poder mostrarte su
        estado. Las contraseñas se almacenan cifradas y nunca en texto plano.
      </p>
      <p>
        Los pagos con tarjeta se procesan con Stripe: los datos de tu tarjeta no llegan a
        nuestros servidores.
      </p>
      <p>
        Para eliminar tus datos escribe a través de la página de{" "}
        <a href="/contact">contacto</a>.
      </p>
    </div>
  );
}

export default PrivacyPolicy;
