const seriesValidator = require('../services/series_validator.service');
const logger = require('../services/logger.service');

exports.consultarSerie = async (req, res) => {
    try {
        const body = req.body || {};
        const result = await seriesValidator.consultarSerieTelcos(req.query.serie || body.serie, {
            loginCustodio: req.query.loginCustodio || req.query.LOGIN_CUSTODIO || body.loginCustodio || body.LOGIN_CUSTODIO,
            nombreCustodio: req.query.nombreCustodio || req.query.NOMBRE_CUSTODIO || body.nombreCustodio || body.NOMBRE_CUSTODIO,
            estado: req.query.estado || req.query.ESTADO || body.estado || body.ESTADO,
            tipoArticulo: req.query.tipoArticulo || req.query.TIPO_ARTICULO || body.tipoArticulo || body.TIPO_ARTICULO
        });
        res.json(result);
    } catch (error) {
        const body = req.body || {};
        await logger.logError('No se pudo validar la serie', {
            serie: req.query.serie || body.serie || '',
            status: error.statusCode || 500,
            error: error.message
        }).catch(() => {});
        res.status(error.statusCode || 500).json({
            ok: false,
            error: error.message || 'No se pudo validar la serie.',
            code: error.code || 'SERIES_VALIDATION_ERROR',
            serie: error.serie || req.query.serie || body.serie || '',
            attempts: error.attempts || undefined,
            recommendation: error.recommendation || undefined
        });
    }
};
