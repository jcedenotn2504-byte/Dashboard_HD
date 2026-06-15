const router = require('express').Router();
const { obtenerLinks } = require('../controllers/links.controller');

router.get('/', obtenerLinks);

module.exports = router;
