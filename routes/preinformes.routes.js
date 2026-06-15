const router = require('express').Router();
const {
    cerrarPreinforme,
    guardarPreinforme,
    obtenerPreinforme,
    pausarPreinforme
} = require('../controllers/preinformes.controller');
const sessionAuth = require('../middleware/sessionAuth');

router.use(sessionAuth);
router.get('/:tareaId', obtenerPreinforme);
router.post('/:tareaId/guardar', guardarPreinforme);
router.post('/:tareaId/pausar', pausarPreinforme);
router.post('/:tareaId/cerrar', cerrarPreinforme);

module.exports = router;
