const preinformes = require('../services/preinformes.service');
const tareasApi = require('../services/tareasApi.service');
const formatosInformes = require('../services/formatosInformes.service');
const {
    assertAllowedUser,
    assertTaskBelongsToUser,
    getAllowedUser,
    getRequestedUser
} = require('../services/usuarioSeguro.service');

function getPayload(req, estado) {
    return {
        tareaId: req.params.tareaId,
        usuario: getRequestedUser(req) || req.body.usuario || getAllowedUser(),
        tipoFormulario: req.body.tipoFormulario || 'FOR_HEL_08',
        estado,
        datos: req.body.datos || {},
        observacion: req.body.observacion || ''
    };
}

function handleError(res, fallbackMessage, error) {
    res.status(error.statusCode || 500).json({ msg: fallbackMessage, error: error.message });
}

async function validarTareaDelUsuario(tareaId, usuario) {
    assertAllowedUser(usuario);
    const detalle = await tareasApi.obtenerDetalleTarea(tareaId, usuario);
    assertTaskBelongsToUser(detalle.tarea, usuario);
}

exports.obtenerPreinforme = async (req, res) => {
    try {
        const usuario = getRequestedUser(req) || req.query.usuario || getAllowedUser();
        assertAllowedUser(usuario);
        const tipoFormulario = req.query.tipoFormulario || 'FOR_HEL_08';
        const preinforme = await preinformes.obtenerPreinforme(req.params.tareaId, tipoFormulario);
        res.json({ preinforme });
    } catch (error) {
        handleError(res, 'No se pudo consultar el preinforme.', error);
    }
};

exports.guardarPreinforme = async (req, res) => {
    try {
        const payload = getPayload(req, 'GUARDADO');
        assertAllowedUser(payload.usuario);
        const preinforme = await preinformes.guardarPreinforme(payload);
        res.json({ msg: 'Preinforme guardado.', preinforme });
    } catch (error) {
        handleError(res, 'No se pudo guardar el preinforme.', error);
    }
};

exports.pausarPreinforme = async (req, res) => {
    try {
        const payload = getPayload(req, 'PAUSADO');
        await validarTareaDelUsuario(payload.tareaId, payload.usuario);
        const preinforme = await preinformes.guardarPreinforme(payload);
        const tarea = await tareasApi.pausarTarea(payload.tareaId, payload.observacion, payload.usuario);

        res.json({
            msg: 'Preinforme guardado y tarea pausada.',
            preinforme,
            tarea
        });
    } catch (error) {
        handleError(res, 'No se pudo pausar la tarea.', error);
    }
};

exports.cerrarPreinforme = async (req, res) => {
    try {
        const payload = getPayload(req, 'CERRADO');
        await validarTareaDelUsuario(payload.tareaId, payload.usuario);
        const preinforme = await preinformes.guardarPreinforme(payload);
        let archivo = null;
        let archivoTelcos = null;

        if (payload.tipoFormulario === 'FOR_HEL_08') {
            archivo = await formatosInformes.generarForHel08Xlsx({
                tareaId: payload.tareaId,
                datos: payload.datos
            });
            archivoTelcos = await tareasApi.subirArchivoTarea(payload.tareaId, archivo.path, payload.usuario);
        }

        const tarea = await tareasApi.cerrarTarea(payload.tareaId, payload.observacion, payload.usuario);

        res.json({
            msg: 'Preinforme guardado y tarea cerrada.',
            preinforme,
            archivo,
            archivoTelcos,
            tarea
        });
    } catch (error) {
        handleError(res, 'No se pudo cerrar la tarea.', error);
    }
};
