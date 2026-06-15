const router = require('express').Router();
const { crearEvaluacion, obtenerEvaluaciones } = require('../controllers/evaluaciones.controller');
const auth = require('../middleware/auth');

router.post('/', auth, crearEvaluacion);
router.get('/', auth, obtenerEvaluaciones);

module.exports = router;