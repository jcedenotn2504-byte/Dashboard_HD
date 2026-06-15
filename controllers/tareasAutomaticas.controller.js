const tareasAutomaticas = require('../services/tareasAutomaticas.service');
const { getRequestedUser, getSessionUser } = require('../services/usuarioSeguro.service');

function handleError(res, fallbackMessage, error) {
    res.status(error.statusCode || 500).json({
        msg: fallbackMessage,
        error: error.message
    });
}

exports.crearTareaAutomatica = async (req, res) => {
    try {
        const usuarioSolicitante = getRequestedUser(req) || getSessionUser(req) || req.body.usuarioSolicitante || req.body.usuario || '';
        const payload = {
            accion: req.body.accion,
            target: req.body.target,
            targets: req.body.targets || [],
            opciones: req.body.opciones || [],
            usuarioSolicitante
        };

        if (!payload.target) {
            return res.status(400).json({ msg: 'El campo /{target} es obligatorio.' });
        }

        if (!tareasAutomaticas.validarUsuarioTarget(payload.target)) {
            return res.status(400).json({ msg: 'Usuario invalido. Usa solo letras, numeros, punto, guion o guion bajo.' });
        }

        const result = await tareasAutomaticas.crearTareaAutomatica(payload);
        res.json({
            msg: 'Tarea automatica creada en Telcos.',
            ...result
        });
    } catch (error) {
        handleError(res, 'No se pudo crear la tarea automatica.', error);
    }
};

exports.crearPerfilVPN = async (req, res) => {
    try {
        const rawInput = req.body.comando || req.body.target || '';
        const target = req.body.target || tareasAutomaticas.extraerTargetPerfilVPN(rawInput);
        const usuarioSolicitante = getRequestedUser(req) || getSessionUser(req) || req.body.usuarioSolicitante || req.body.usuario || '';
        const result = await tareasAutomaticas.crearTareaPerfilVPN(target, usuarioSolicitante);
        res.json(result);
    } catch (error) {
        handleError(res, 'No se pudo crear la tarea para perfiles VPN.', error);
    }
};
