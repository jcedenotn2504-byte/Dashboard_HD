const express = require('express');
const router = express.Router();
const sessionAuth = require('../middleware/sessionAuth');
const foroController = require('../controllers/foro.controller');

router.use(sessionAuth);

router.get('/', foroController.listarMensajes);
router.post('/', foroController.crearMensaje);

module.exports = router;
