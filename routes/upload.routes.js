const router = require('express').Router();
const upload = require('../config/multer');
const auth = require('../middleware/auth');
const { subirFoto, obtenerFotos } = require('../controllers/upload.controller');

router.get('/:evaluacion_id', obtenerFotos);
router.post('/', auth, upload.single('foto'), subirFoto);

module.exports = router;
