// src/App.js
// Enrutado principal del patio de comidas. El diseño envuelve todas las páginas
// con el Header, el Footer y los proveedores de Autenticación y Carrito.
import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import RutaProtegida from './components/RutaProtegida';
import Header from './components/Header';
import Footer from './components/Footer';

// Páginas comunes
import Inicio from './pages/Inicio';
import Local from './pages/Local';
import Carrito from './pages/Carrito';
import Checkout from './pages/Checkout';
import Pedido from './pages/Pedido';
import MisPedidos from './pages/MisPedidos';

// Autenticación
import Login from './pages/Login';
import Registro from './pages/Registro';

// Cocina (rol local)
import Cocina from './pages/cocina/Cocina';
import MenuLocal from './pages/cocina/MenuLocal';

// Administrador
import Admin from './pages/admin/Admin';
import LocalesAdmin from './pages/admin/Locales';
import UsuariosAdmin from './pages/admin/Usuarios';

// Páginas estáticas
import About from './pages/About';
import PrivacyPolicy from './pages/PrivacyPolicy';
import ContactAndFeedback from './pages/ContactAndFeedback';

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Router>
          <div className="patio-app">
            <Header />
            <main className="patio-contenido container my-4">
              <Routes>
                {/* Públicas / Clientes */}
                <Route path="/" element={<Inicio />} />
                <Route path="/locales/:id" element={<Local />} />
                <Route path="/login" element={<Login />} />
                <Route path="/registro" element={<Registro />} />
                <Route path="/about" element={<About />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/contact" element={<ContactAndFeedback />} />

                {/* Carrito y pedidos (cliente) */}
                <Route
                  path="/carrito"
                  element={
                    <RutaProtegida roles={['cliente']}>
                      <Carrito />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="/checkout"
                  element={
                    <RutaProtegida roles={['cliente']}>
                      <Checkout />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="/pedidos"
                  element={
                    <RutaProtegida roles={['cliente']}>
                      <MisPedidos />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="/pedidos/:id"
                  element={
                    <RutaProtegida roles={['cliente', 'admin']}>
                      <Pedido />
                    </RutaProtegida>
                  }
                />

                {/* Cocina (rol local) */}
                <Route
                  path="/cocina"
                  element={
                    <RutaProtegida roles={['local']}>
                      <Cocina />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="/mi-menu"
                  element={
                    <RutaProtegida roles={['local']}>
                      <MenuLocal />
                    </RutaProtegida>
                  }
                />

                {/* Administrador */}
                <Route
                  path="/admin"
                  element={
                    <RutaProtegida roles={['admin']}>
                      <Admin />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="/admin/locales"
                  element={
                    <RutaProtegida roles={['admin']}>
                      <LocalesAdmin />
                    </RutaProtegida>
                  }
                />
                <Route
                  path="/admin/usuarios"
                  element={
                    <RutaProtegida roles={['admin']}>
                      <UsuariosAdmin />
                    </RutaProtegida>
                  }
                />
              </Routes>
            </main>
            <Footer />
          </div>
        </Router>
      </CartProvider>
    </AuthProvider>
  );
}
