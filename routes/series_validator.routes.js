const router = require('express').Router();
const seriesValidatorController = require('../controllers/series_validator.controller');

router.get('/', seriesValidatorController.consultarSerie);
router.post('/', seriesValidatorController.consultarSerie);

module.exports = router;
