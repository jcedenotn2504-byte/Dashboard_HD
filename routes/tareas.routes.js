const router = require('express').Router();
const {
    cerrarTarea,
    iniciarTarea,
    listarMotivos,
    listarTareas,
    pausarTarea,
    playTarea,
    sincronizarTareas
} = require('../controllers/tareas.controller');
const sessionAuth = require('../middleware/sessionAuth');

router.use(sessionAuth);
router.get('/', listarTareas);
router.post('/sincronizar', sincronizarTareas);
router.get('/motivos', listarMotivos);
router.post('/:tareaId/play', playTarea);
router.post('/:tareaId/pausar', pausarTarea);
router.post('/:tareaId/cerrar', cerrarTarea);
router.get('/:tareaId/iniciar', iniciarTarea);

module.exports = router;
