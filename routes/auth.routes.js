const router = require('express').Router();
const { changePassword, login, logout, me } = require('../controllers/auth.controller');
const sessionAuth = require('../middleware/sessionAuth');

router.post('/login', login);
router.post('/change-password', changePassword);
router.post('/logout', logout);
router.get('/me', sessionAuth, me);

module.exports = router;
