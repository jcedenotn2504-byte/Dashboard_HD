const consultaPuertos = require('../services/consulta_puertos.service');
const logger = require('../services/logger.service');

function handleError(res, fallbackMessage, error) {
    res.status(error.statusCode || 500).json({
        ok: false,
        error: error.message || fallbackMessage
    });
}

exports.listarUbicaciones = (req, res) => {
    try {
        res.json({
            ok: true,
            ubicaciones: consultaPuertos.listarUbicaciones()
        });
    } catch (error) {
        handleError(res, 'No se pudieron listar las ubicaciones.', error);
    }
};

exports.listarSwitches = (req, res) => {
    try {
        const ubicacion = req.query.ubicacion || '';
        res.json({
            ok: true,
            ubicacion,
            switches: consultaPuertos.listarSwitches(ubicacion)
        });
    } catch (error) {
        handleError(res, 'No se pudieron listar los switches.', error);
    }
};

exports.consultarEstadoPuertos = async (req, res) => {
    try {
        const result = await consultaPuertos.consultarEstadoPuertos(req.body || {});
        await logger.logInfo('Consulta de puertos ejecutada', {
            ubicacion: result.switch.ubicacion,
            switch: result.switch.nombre,
            ip: result.switch.ip,
            total: result.total
        }).catch(() => {});
        res.json(result);
    } catch (error) {
        await logger.logError('No se pudo consultar estado de puertos', {
            ubicacion: req.body && req.body.ubicacion,
            switchNombre: req.body && req.body.switchNombre,
            status: error.statusCode || 500,
            error: error.message
        }).catch(() => {});
        handleError(res, 'No se pudo consultar el estado de puertos.', error);
    }
};

exports.generarBackupSwitch = async (req, res) => {
    try {
        const result = await consultaPuertos.generarBackupSwitch(req.body || {});
        await logger.logInfo('Backup de switch generado', {
            ubicacion: result.switch.ubicacion,
            switch: result.switch.nombre,
            ip: result.switch.ip,
            archivo: result.fileName
        }).catch(() => {});
        res.json(result);
    } catch (error) {
        await logger.logError('No se pudo generar backup de switch', {
            ubicacion: req.body && req.body.ubicacion,
            switchNombre: req.body && req.body.switchNombre,
            status: error.statusCode || 500,
            error: error.message
        }).catch(() => {});
        handleError(res, 'No se pudo generar el backup del switch.', error);
    }
};
