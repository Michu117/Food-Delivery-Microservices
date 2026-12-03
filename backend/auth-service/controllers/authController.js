// backend/auth-service/controllers/authController.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Usuario = require('../models/Usuario');

const MIN_PASSWORD = 6;

const normalizarEmail = (email) => String(email).trim().toLowerCase();

// Un solo payload para los tres roles: { id, nombre, email, rol, restauranteId? }
const firmarToken = (usuario) => {
  const payload = {
    id: usuario._id,
    nombre: usuario.nombre,
    email: usuario.email,
    rol: usuario.rol,
  };
  if (usuario.restauranteId) payload.restauranteId = usuario.restauranteId;

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
};

// Lo que se devuelve al cliente: sin passwordHash.
const usuarioPublico = (usuario) => ({
  id: usuario._id,
  nombre: usuario.nombre,
  email: usuario.email,
  rol: usuario.rol,
  restauranteId: usuario.restauranteId || null,
});

const validarPassword = (password) =>
  typeof password === 'string' && password.length >= MIN_PASSWORD;

// @desc    Registro público. Siempre crea clientes, nunca admins ni locales.
// @route   POST /api/auth/registro
// @access  Público
exports.registro = async (req, res, next) => {
  try {
    const { nombre, email, password } = req.body || {};

    if (!nombre || !email || !password) {
      return res.status(400).json({ message: 'nombre, email y password son obligatorios.' });
    }
    if (!validarPassword(password)) {
      return res.status(400).json({ message: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.` });
    }

    const correo = normalizarEmail(email);
    if (await Usuario.exists({ email: correo })) {
      return res.status(409).json({ message: 'Ese email ya está registrado.' });
    }

    // El rol se ignora si viene en el cuerpo: el registro es solo de clientes.
    const usuario = await Usuario.create({
      nombre: String(nombre).trim(),
      email: correo,
      passwordHash: await bcrypt.hash(password, 10),
      rol: 'cliente',
    });

    res.status(201).json({ token: firmarToken(usuario), usuario: usuarioPublico(usuario) });
  } catch (err) {
    next(err);
  }
};

// @desc    Login de cualquier rol (cliente, local o admin).
// @route   POST /api/auth/login
// @access  Público
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: 'email y password son obligatorios.' });
    }

    const usuario = await Usuario.findOne({ email: normalizarEmail(email) });
    const valido = usuario && (await bcrypt.compare(password, usuario.passwordHash));
    if (!valido) {
      return res.status(401).json({ message: 'Credenciales incorrectas.' });
    }

    res.json({ token: firmarToken(usuario), usuario: usuarioPublico(usuario) });
  } catch (err) {
    next(err);
  }
};

// @desc    Usuario del token (siempre fresco, desde la base).
// @route   GET /api/auth/yo
// @access  Privado (cualquier rol)
exports.yo = async (req, res, next) => {
  try {
    const usuario = await Usuario.findById(req.usuario.id);
    if (!usuario) {
      return res.status(401).json({ message: 'El usuario de este token ya no existe.' });
    }
    res.json({ usuario: usuarioPublico(usuario) });
  } catch (err) {
    next(err);
  }
};

// @desc    Lista usuarios. El admin lo usa para ver las cocinas de cada local
//          antes de dar de alta una nueva.
// @route   GET /api/auth/usuarios?rol=local
// @access  Privado (solo admin)
exports.listarUsuarios = async (req, res, next) => {
  try {
    const filtro = {};
    if (req.query.rol) {
      if (!['admin', 'local', 'cliente'].includes(req.query.rol)) {
        return res.status(400).json({ message: 'rol debe ser admin, local o cliente.' });
      }
      filtro.rol = req.query.rol;
    }

    // Cosmos DB (API de MongoDB) solo ordena por campos con índice; se ordena en memoria.
    const usuarios = (await Usuario.find(filtro)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    res.json(usuarios.map(usuarioPublico));
  } catch (err) {
    next(err);
  }
};

// @desc    Crea usuarios 'local' de un local (el admin da de alta a las cocinas).
// @route   POST /api/auth/usuarios
// @access  Privado (solo admin)
exports.crearUsuario = async (req, res, next) => {
  try {
    const { nombre, email, password, restauranteId } = req.body || {};

    if (!nombre || !email || !password || !restauranteId) {
      return res.status(400).json({
        message: 'nombre, email, password y restauranteId son obligatorios.',
      });
    }
    if (!validarPassword(password)) {
      return res.status(400).json({ message: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.` });
    }
    if (!mongoose.isValidObjectId(restauranteId)) {
      return res.status(400).json({ message: 'restauranteId no es un id válido.' });
    }

    const correo = normalizarEmail(email);
    if (await Usuario.exists({ email: correo })) {
      return res.status(409).json({ message: 'Ese email ya está registrado.' });
    }

    const usuario = await Usuario.create({
      nombre: String(nombre).trim(),
      email: correo,
      passwordHash: await bcrypt.hash(password, 10),
      rol: 'local',
      restauranteId,
    });

    res.status(201).json({ usuario: usuarioPublico(usuario) });
  } catch (err) {
    next(err);
  }
};
