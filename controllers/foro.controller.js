const foroService = require('../services/foro.service');
const { getSessionUser } = require('../services/usuarioSeguro.service');

function sendError(res, error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
        error: error.message || 'No se pudo procesar el foro operativo.'
    });
}

exports.listarMensajes = async (req, res) => {
    try {
        const result = await foroService.listarMensajes({ limit: req.query.limit });
        res.json(result);
    } catch (error) {
        sendError(res, error);
    }
};

exports.crearMensaje = async (req, res) => {
    try {
        const mensaje = await foroService.crearMensaje({
            usuario: getSessionUser(req),
            titulo: req.body.titulo,
            mensaje: req.body.mensaje,
            parentId: req.body.parentId
        });

        res.status(201).json({
            msg: 'Mensaje publicado.',
            mensaje
        });
    } catch (error) {
        sendError(res, error);
    }
};
