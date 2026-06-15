const router = require('express').Router();
const certProfilesController = require('../controllers/cert_profiles.controller');
const sessionAuth = require('../middleware/sessionAuth');

router.use(sessionAuth);
router.get('/', certProfilesController.listCertProfiles);

module.exports = router;
