// src/components/PagoTarjeta.js
// Formulario de pago con Stripe. Pide el cobro a payment-service (que toma el
// importe del total real del pedido) y lo confirma con Stripe.js.
import React, { useEffect, useRef, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import api, { mensajeDe, codigoDe } from '../api';
import { STRIPE_PUBLISHABLE_KEY, dinero } from '../config';

// loadStripe se llama una sola vez: la promesa debe ser estable entre renders.
const stripePromise = STRIPE_PUBLISHABLE_KEY ? loadStripe(STRIPE_PUBLISHABLE_KEY) : null;

function Formulario({ pedido, onExito }) {
  const stripe = useStripe();
  const elementos = useElements();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  const pagar = async (e) => {
    e.preventDefault();
    if (!stripe || !elementos) {
      // Red de seguridad: el botón ya está deshabilitado hasta que Stripe esté listo.
      setError('El formulario de pago aún se está cargando. Pulsa «Pagar» de nuevo en unos segundos.');
      return;
    }

    setEnviando(true);
    setError('');
    const { error: fallo } = await stripe.confirmPayment({
      // La clave es `elements` (API de Stripe); el valor es nuestra variable.
      elements: elementos,
      confirmParams: { return_url: `${window.location.origin}/pedidos/${pedido._id}` },
      redirect: 'if_required',
    });
    setEnviando(false);

    // Sin error: el PaymentIntent quedó confirmado. El webhook de Stripe es el
    // que marca el pedido como pagado; la página se actualiza por Socket.IO.
    if (fallo) setError(fallo.message || 'No se pudo completar el pago.');
    else onExito();
  };

  return (
    <form onSubmit={pagar} className="formulario-pago">
      {error && <div className="alert alert-danger">{error}</div>}
      <PaymentElement />
      <button
        type="submit"
        className="btn btn-primary btn-lg w-100 mt-3"
        disabled={!stripe || !elementos || enviando}
      >
        {enviando ? 'Procesando…' : `Pagar ${dinero(pedido.total)}`}
      </button>
      <p className="text-muted small mt-2">
        Modo de prueba: usa la tarjeta <code>4242 4242 4242 4242</code>, cualquier fecha futura y
        cualquier CVC.
      </p>
    </form>
  );
}

export default function PagoTarjeta({ pedido, onExito }) {
  const [clientSecret, setClientSecret] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);

  // onExito se guarda en una ref: si entrara en las deps del effect, cada render
  // del padre volvería a pedir un cobro a payment-service.
  const exito = useRef(onExito);
  exito.current = onExito;

  useEffect(() => {
    let vivo = true;
    api
      .post('/payment/api/pagos/intento', { pedidoId: pedido._id })
      .then((res) => vivo && setClientSecret(res.data.clientSecret))
      .catch((err) => {
        if (!vivo) return;
        // 409 = ya estaba pagado: no hay nada que cobrar.
        if (codigoDe(err) === 409) exito.current();
        else setError(mensajeDe(err));
      })
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, [pedido._id]);

  if (cargando) return <p className="text-muted">Preparando el pago…</p>;
  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!stripePromise) {
    return (
      <div className="alert alert-warning">
        Falta la clave publicable de Stripe (REACT_APP_STRIPE_PUBLISHABLE_KEY).
      </div>
    );
  }
  if (!clientSecret) return null;

  return (
    <Elements stripe={stripePromise} options={{ clientSecret }}>
      <Formulario pedido={pedido} onExito={onExito} />
    </Elements>
  );
}
