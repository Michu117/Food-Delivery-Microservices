const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const { verificarToken } = require('../../common/middleware/verificarToken.js');

// Públicas
router.post('/registro', authController.registro);
router.post('/login', authController.login);

// Autenticadas
router.get('/yo', verificarToken(), authController.yo);
router.get('/usuarios', verificarToken(['admin']), authController.listarUsuarios);
router.post('/usuarios', verificarToken(['admin']), authController.crearUsuario);

module.exports = router;
