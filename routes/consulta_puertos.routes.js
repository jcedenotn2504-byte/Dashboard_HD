const router = require('express').Router();
const consultaPuertosController = require('../controllers/consulta_puertos.controller');

router.get('/ubicaciones', consultaPuertosController.listarUbicaciones);
router.get('/switches', consultaPuertosController.listarSwitches);
router.post('/estado', consultaPuertosController.consultarEstadoPuertos);
router.post('/backup', consultaPuertosController.generarBackupSwitch);

module.exports = router;
