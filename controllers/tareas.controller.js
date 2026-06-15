const tareasApi = require('../services/tareasApi.service');
const telcosApi = require('../services/telcosApi.service');
const preinformes = require('../services/preinformes.service');
const {
    assertAllowedUser,
    assertTaskBelongsToUser,
    getRequestedUser
} = require('../services/usuarioSeguro.service');

function handleError(res, fallbackMessage, error) {
    res.status(error.statusCode || 500).json({ msg: fallbackMessage, error: error.message });
}

function getLimitValues(req) {
    return req.body.limitValues || req.query.limitValues || req.body.limit || req.query.limit;
}

exports.sincronizarTareas = async (req, res) => {
    try {
        const usuario = getRequestedUser(req);
        const estado = req.body.estado || req.query.estado;
        const limitValues = getLimitValues(req);
        assertAllowedUser(usuario);
        const result = await tareasApi.sincronizarAsignadas(usuario, estado, { limitValues });
        res.json(result);
    } catch (error) {
        handleError(res, 'No se pudieron sincronizar las tareas.', error);
    }
};

exports.listarTareas = async (req, res) => {
    try {
        const usuario = getRequestedUser(req);
        const estado = req.query.estado || req.body.estado;
        const limitValues = getLimitValues(req);
        assertAllowedUser(usuario);
        const result = await tareasApi.listarTareasPorUsuario(usuario, estado, { limitValues });
        res.json({
            ...result,
            usuario,
            estado: result.estado || estado,
            total: result.tareas.length
        });
    } catch (error) {
        handleError(res, 'No se pudieron listar las tareas.', error);
    }
};

exports.listarMotivos = async (req, res) => {
    try {
        const accion = req.query.accion || 'Pausa';
        const usuario = getRequestedUser(req);
        const result = await tareasApi.listarMotivos(accion, usuario);
        res.json(result);
    } catch (error) {
        handleError(res, 'No se pudieron consultar los motivos.', error);
    }
};

async function obtenerTareaValidada(tareaId, usuario) {
    assertAllowedUser(usuario);
    const detalle = await tareasApi.obtenerDetalleTarea(tareaId, usuario);
    assertTaskBelongsToUser(detalle.tarea, usuario);
    return detalle.tarea;
}

exports.playTarea = async (req, res) => {
    try {
        const usuario = getRequestedUser(req);
        const { tareaId } = req.params;
        const observacion = req.body.observacion || 'Tarea reanudada desde dashboard Help Desk.';
        const tarea = await obtenerTareaValidada(tareaId, usuario);
        const result = await tareasApi.playTarea(tareaId, tarea.estado, observacion, usuario);

        res.json({ msg: 'Accion Play enviada a Telcos.', tareaId, usuario, estadoAnterior: tarea.estado, result });
    } catch (error) {
        handleError(res, 'No se pudo ejecutar Play sobre la tarea.', error);
    }
};

exports.pausarTarea = async (req, res) => {
    try {
        const usuario = getRequestedUser(req);
        const { tareaId } = req.params;
        const observacion = req.body.observacion || 'Tarea pausada desde dashboard Help Desk.';
        await obtenerTareaValidada(tareaId, usuario);
        const result = await tareasApi.pausarTarea(tareaId, observacion, usuario);

        res.json({ msg: 'Pausa enviada a Telcos.', tareaId, usuario, result });
    } catch (error) {
        handleError(res, 'No se pudo pausar la tarea.', error);
    }
};

exports.cerrarTarea = async (req, res) => {
    try {
        const usuario = getRequestedUser(req);
        const { tareaId } = req.params;
        const observacion = req.body.observacion || '';

        if (!observacion.trim()) {
            const error = new Error('La observacion es obligatoria para cerrar la tarea.');
            error.statusCode = 400;
            throw error;
        }

        await obtenerTareaValidada(tareaId, usuario);
        const result = await tareasApi.cerrarTarea(tareaId, observacion, usuario);

        res.json({ msg: 'Cierre enviado a Telcos.', tareaId, usuario, result });
    } catch (error) {
        handleError(res, 'No se pudo cerrar la tarea.', error);
    }
};

exports.iniciarTarea = async (req, res) => {
    try {
        const usuario = getRequestedUser(req);
        assertAllowedUser(usuario);
        const { tareaId } = req.params;
        const detalle = await tareasApi.obtenerDetalleTarea(tareaId, usuario);
        assertTaskBelongsToUser(detalle.tarea, usuario);
        const equipo = await telcosApi.obtenerEquipoParaTarea(detalle.tarea);
        const tipoFormulario = req.query.tipoFormulario || req.query.formulario || detalle.tarea.formulario || tareasApi.classifyForm(detalle.tarea);
        const preinforme = await preinformes.obtenerPreinforme(tareaId, tipoFormulario);

        res.json({
            configured: detalle.configured,
            usuario,
            tarea: {
                ...detalle.tarea,
                formulario: tipoFormulario
            },
            equipo,
            preinforme
        });
    } catch (error) {
        handleError(res, 'No se pudo iniciar la tarea.', error);
    }
};
