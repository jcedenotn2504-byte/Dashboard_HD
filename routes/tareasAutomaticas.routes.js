const router = require('express').Router();
const {
    crearPerfilVPN,
    crearTareaAutomatica
} = require('../controllers/tareasAutomaticas.controller');
const sessionAuth = require('../middleware/sessionAuth');

router.use(sessionAuth);
router.post('/perfil-vpn', crearPerfilVPN);
router.post('/', crearTareaAutomatica);

module.exports = router;
