const router = require('express').Router();
const { obtenerManuales } = require('../controllers/manuales.controller');

router.get('/', obtenerManuales);

module.exports = router;
