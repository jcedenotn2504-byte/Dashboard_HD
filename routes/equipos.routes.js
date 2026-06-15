const router = require('express').Router();
const { crearEquipo, obtenerEquipos } = require('../controllers/equipos.controller');
const auth = require('../middleware/auth');

router.post('/', auth, crearEquipo);
router.get('/', auth, obtenerEquipos);

module.exports = router;