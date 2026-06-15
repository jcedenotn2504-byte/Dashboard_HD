const { authenticateRequest } = require('../services/sessionAuth.service');

module.exports = (req, res, next) => {
    try {
        const session = authenticateRequest(req);
        req.sessionUser = session.usuario;
        req.user = {
            ...(req.user || {}),
            ...session
        };
        next();
    } catch (error) {
        res.status(error.statusCode || 401).json({
            msg: error.message || 'Sesion requerida.'
        });
    }
};
