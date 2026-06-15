require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { parseObservacionEquipo } = require('./observacionParser.service');
const {
    getTokenEnvCandidates,
    getUserScopedToken,
    getUserScopedValue,
    shouldRequireUserScopedToken
} = require('./userApiProfiles.service');

const DEFAULT_FORM = 'FOR_HEL_08';
const DEFAULT_BASE_URL = 'https://apis.i.telconet.net';
const DEFAULT_LIST_PATH = '/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}';
const DEFAULT_DETAIL_PATH = '/tareas/{tareaId}';
const DEFAULT_ACCEPT_PATH = '/tareas/{tareaId}/cambio-estado?accion=Iniciar';
const DEFAULT_STATE_PATH = '/tareas/{tareaId}/cambio-estado?accion={accion}';
const DEFAULT_PAUSE_PATH = '/tareas/{tareaId}/pausa';
const DEFAULT_CLOSE_PATH = '/tareas/{tareaId}/finalizacion';
const DEFAULT_UPLOAD_PATH = '/tareas/{tareaId}/archivos';
const DEFAULT_MOTIVES_PATH = '/tareas/motivos?accion={accion}';

function looksLikeJwt(value) {
    return typeof value === 'string' && value.split('.').length === 3 && value.length > 80;
}

function getBearerToken(usuario = '') {
    const fallback = process.env.TASKS_API_TOKEN
        || (looksLikeJwt(process.env.JWT_SECRET) ? process.env.JWT_SECRET : '');
    return getUserScopedToken('TASKS_API', usuario, fallback);
}

function getApiConfig(usuario = '') {
    return {
        baseUrl: getUserScopedValue('TASKS_API', usuario, 'BASE_URL', process.env.TASKS_API_BASE_URL || DEFAULT_BASE_URL),
        token: getBearerToken(usuario),
        empresaId: getUserScopedValue('TASKS_API', usuario, 'EMPRESA_ID', process.env.TASKS_API_EMPRESA_ID || '10'),
        limitValues: getUserScopedValue('TASKS_API', usuario, 'LIMIT_VALUES', process.env.TASKS_API_LIMIT_VALUES || '100'),
        defaultEstado: getUserScopedValue('TASKS_API', usuario, 'DEFAULT_ESTADO', process.env.TASKS_DEFAULT_ESTADO || 'Pausada'),
        pauseMotivoId: getUserScopedValue('TASKS_API', usuario, 'PAUSE_MOTIVO_ID', process.env.TASKS_API_PAUSE_MOTIVO_ID),
        finalTipoId: getUserScopedValue('TASKS_API', usuario, 'FINAL_TIPO_ID', process.env.TASKS_API_FINAL_TIPO_ID || '6179'),
        listPath: getUserScopedValue('TASKS_API', usuario, 'LIST_PATH', process.env.TASKS_API_LIST_PATH || DEFAULT_LIST_PATH),
        detailPath: getUserScopedValue('TASKS_API', usuario, 'DETAIL_PATH', process.env.TASKS_API_DETAIL_PATH || DEFAULT_DETAIL_PATH),
        acceptPath: getUserScopedValue('TASKS_API', usuario, 'ACCEPT_PATH', process.env.TASKS_API_ACCEPT_PATH || DEFAULT_ACCEPT_PATH),
        statePath: getUserScopedValue('TASKS_API', usuario, 'STATE_PATH', process.env.TASKS_API_STATE_PATH || DEFAULT_STATE_PATH),
        pausePath: getUserScopedValue('TASKS_API', usuario, 'PAUSE_PATH', process.env.TASKS_API_PAUSE_PATH || DEFAULT_PAUSE_PATH),
        closePath: getUserScopedValue('TASKS_API', usuario, 'CLOSE_PATH', process.env.TASKS_API_CLOSE_PATH || DEFAULT_CLOSE_PATH),
        uploadPath: getUserScopedValue('TASKS_API', usuario, 'UPLOAD_PATH', process.env.TASKS_API_UPLOAD_PATH || DEFAULT_UPLOAD_PATH),
        uploadField: getUserScopedValue('TASKS_API', usuario, 'UPLOAD_FIELD', process.env.TASKS_API_UPLOAD_FIELD || 'archivo'),
        motivesPath: getUserScopedValue('TASKS_API', usuario, 'MOTIVES_PATH', process.env.TASKS_API_MOTIVES_PATH || DEFAULT_MOTIVES_PATH)
    };
}

function apiConfigured(requiredPath, usuario = '') {
    const config = getApiConfig(usuario);
    if (!config.token && shouldRequireUserScopedToken('TASKS_API', usuario)) {
        const envNames = getTokenEnvCandidates('TASKS_API', usuario).join(' o ');
        throw createApiError(
            'Falta configurar ' + envNames + ' para operar tareas Telcos con este usuario.',
            503
        );
    }
    return Boolean(config.baseUrl && config.token && config[requiredPath]);
}

function replaceParams(path, params) {
    return Object.keys(params).reduce((currentPath, key) => {
        const value = params[key] === undefined || params[key] === null ? '' : params[key];
        return currentPath.replaceAll('{' + key + '}', encodeURIComponent(value));
    }, path);
}

function normalizeLimitValues(value) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return '25';
    }
    return String(Math.min(parsed, 200));
}

async function callApi(pathKey, params = {}, options = {}) {
    const usuario = options.usuario || params.usuario || '';
    const config = getApiConfig(usuario);

    if (!config.baseUrl || !config.token || !config[pathKey]) {
        throw new Error('API de tareas pendiente de configuracion: ' + pathKey);
    }

    if (typeof fetch !== 'function') {
        throw new Error('La version de Node no tiene fetch global. Usa Node 18+ o agrega un cliente HTTP.');
    }

    const baseUrl = config.baseUrl.replace(/\/$/, '');
    const path = replaceParams(config[pathKey], {
        limitValues: config.limitValues,
        ...params
    });
    const url = baseUrl + path;
    const headers = {
        'Content-Type': 'application/json',
        empresaId: config.empresaId,
        Authorization: 'Bearer ' + config.token,
        ...options.headers
    };

    const response = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

    if (!response.ok) {
        throw new Error('API de tareas respondio ' + response.status + ': ' + JSON.stringify(data));
    }

    return data;
}

function getFirstDefined(source, keys) {
    for (const key of keys) {
        if (source && source[key] !== undefined && source[key] !== null && source[key] !== '') {
            return source[key];
        }
    }

    return '';
}

function normalizeTask(rawTask, usuario) {
    const tareaId = String(getFirstDefined(rawTask, ['id', 'tareaId', 'taskId', 'numeroTarea', 'NUMERO_TAREA']) || '');
    const cliente = rawTask && rawTask.cliente ? rawTask.cliente : {};
    const asignacion = rawTask && rawTask.asignacion ? rawTask.asignacion : {};

    const detalle = getFirstDefined(rawTask, ['detalle', 'descripcion', 'requerimiento', 'observacion', 'observacionTarea']);
    const parsed = parseObservacionEquipo(detalle);

    return {
        id: tareaId,
        numero: String(getFirstDefined(rawTask, ['numero', 'numeroTarea', 'NUMERO_TAREA', 'codigo']) || tareaId),
        usuarioAsignado: getFirstDefined(rawTask, ['usuarioAsignado', 'responsable', 'usuario', 'asignadoA']) || usuario,
        estado: String(getFirstDefined(rawTask, ['estado', 'estadoTarea', 'status']) || 'ASIGNADA').toUpperCase(),
        elementoId: getFirstDefined(rawTask, ['elementoId', 'elemento_id']),
        tiposTareaId: getFirstDefined(rawTask, ['tiposTareaId', 'tipoTareaId']),
        origenId: getFirstDefined(rawTask, ['origenId']),
        claseId: getFirstDefined(rawTask, ['claseId']),
        clienteLogin: getFirstDefined(cliente, ['login']),
        clienteLoginAux: getFirstDefined(cliente, ['loginAux']),
        asignacionLogin: getFirstDefined(asignacion, ['loginUsuario']),
        fechaHoraCreacion: getFirstDefined(rawTask, ['fechaHoraCreacion']),
        fechaHoraEjecucion: getFirstDefined(rawTask, ['fechaHoraEjecucion']),
        nombreProceso: getFirstDefined(rawTask, ['nombreProceso', 'proceso', 'nombre_proceso', 'processName']),
        nombreSolicitud: getFirstDefined(rawTask, ['nombreSolicitud', 'solicitud', 'nombre_solicitud', 'requestName']),
        nombreTarea: getFirstDefined(rawTask, ['tarea', 'nombreTarea', 'nombre_tarea', 'taskName']),
        tipoEquipo: getFirstDefined(rawTask, ['tipoEquipo', 'tipo', 'categoria', 'claseEquipo', 'claseTarea']),
        usuarioFinal: parsed.usuarioFinal,
        marca: getFirstDefined(rawTask, ['marca', 'brand']) || parsed.marca,
        modelo: getFirstDefined(rawTask, ['modelo', 'model']) || parsed.modelo,
        serie: getFirstDefined(rawTask, ['serie', 'serial']) || parsed.serie,
        imei: getFirstDefined(rawTask, ['imei', 'IMEI']) || parsed.imei,
        nombreEquipo: getFirstDefined(rawTask, ['nombreEquipo', 'equipo', 'nombre', 'descripcionEquipo']) || parsed.nombreEquipo,
        departamento: parsed.departamento,
        detalle,
        raw: rawTask
    };
}

function createApiError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function extractTaskList(payload, usuario) {
    const candidates = [
        payload,
        payload && payload.payload,
        payload && payload.data,
        payload && payload.items,
        payload && payload.results,
        payload && payload.tareas,
        payload && payload.payload && payload.payload.data,
        payload && payload.payload && payload.payload.items,
        payload && payload.payload && payload.payload.tareas,
        payload && payload.data && payload.data.items,
        payload && payload.data && payload.data.tareas
    ];

    const list = candidates.find(Array.isArray) || [];
    return list.map((task) => normalizeTask(task, usuario)).filter((task) => task.id);
}

function parseTaskDateValue(value) {
    if (value === undefined || value === null || value === '') {
        return 0;
    }

    if (value instanceof Date) {
        const time = value.getTime();
        return Number.isFinite(time) ? time : 0;
    }

    const text = String(value).trim();
    const direct = Date.parse(text);
    if (Number.isFinite(direct)) {
        return direct;
    }

    const localMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (!localMatch) {
        return 0;
    }

    const [, day, month, year, hour = '0', minute = '0', second = '0'] = localMatch;
    const parsed = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second)
    ).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
}

function getTaskTimestamp(task) {
    return Math.max(
        parseTaskDateValue(task && task.fechaHoraEjecucion),
        parseTaskDateValue(task && task.fechaHoraCreacion)
    );
}

function sortTasksNewestFirst(tareas) {
    return [...tareas]
        .map((task, index) => ({ task, index, timestamp: getTaskTimestamp(task) }))
        .sort((left, right) => (right.timestamp - left.timestamp) || (left.index - right.index))
        .map((item) => item.task);
}

function buildMockTasks(usuario) {
    return [
        {
            id: 'TAREA-DEMO-001',
            numero: 'TAREA-DEMO-001',
            usuarioAsignado: usuario,
            estado: 'PAUSADA',
            tipoEquipo: 'COMPUTACION',
            marca: 'HP',
            modelo: 'ProDesk 400 G6',
            serie: 'DEMO-SERIE-001',
            nombreEquipo: 'CPU administrativo demo',
            detalle: 'Tarea demo para validar el preinforme FOR HEL 8 mientras llega la API real.',
            raw: { mock: true }
        }
    ];
}

function classifyForm(task) {
    const normalizedText = [
        task.nombreProceso,
        task.nombreSolicitud,
        task.nombreTarea,
        task.tipoEquipo,
        task.nombreEquipo,
        task.detalle,
        task.marca,
        task.modelo
    ].join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    if (normalizedText.includes('pinza') || normalizedText.includes('electrica') || normalizedText.includes('medicion')) {
        return 'FOR_HEL_13';
    }

    const isOtdrOrPowerMeter = /\botdr\b/.test(normalizedText)
        || /\bpower\s*-?\s*meter\b/.test(normalizedText)
        || /\bpowermeter\b/.test(normalizedText);
    const isHelpDeskHardwareMaintenance = normalizedText.includes('tareas help desk hardware mantenimiento')
        || normalizedText.includes('tareas de help desk hardware mantenimiento')
        || (normalizedText.includes('help desk')
            && normalizedText.includes('hardware')
            && normalizedText.includes('mantenimiento'));

    if (isHelpDeskHardwareMaintenance && isOtdrOrPowerMeter) {
        return 'FOR_HEL_07';
    }

    return DEFAULT_FORM;
}

function isAssigned(task) {
    return ['ASIGNADA', 'ASSIGNED', 'PENDIENTE', 'NUEVA'].includes(String(task.estado).toUpperCase());
}

async function listarTareasPorUsuario(usuario, estado, options = {}) {
    const config = getApiConfig(usuario);
    const estadoFiltro = estado || config.defaultEstado;
    const limitValues = normalizeLimitValues(options.limitValues || config.limitValues);

    if (!apiConfigured('listPath', usuario)) {
        return {
            configured: false,
            estado: estadoFiltro,
            limitValues,
            tareas: buildMockTasks(usuario)
        };
    }

    const payload = await callApi('listPath', { usuario, estado: estadoFiltro, limitValues });
    return {
        configured: true,
        estado: estadoFiltro,
        limitValues,
        tareas: sortTasksNewestFirst(extractTaskList(payload, usuario))
    };
}

async function cambiarEstadoTarea(tareaId, accion, observacion, usuario = '') {
    if (!apiConfigured('statePath', usuario)) {
        return { configured: false, tareaId, accion, observacion };
    }

    return callApi('statePath', { tareaId, accion }, {
        usuario,
        method: 'PATCH',
        body: {
            observacion: observacion || ('Accion ' + accion + ' ejecutada desde dashboard Help Desk.')
        }
    });
}

async function aceptarTarea(tareaId, usuario = '') {
    return cambiarEstadoTarea(tareaId, 'Iniciar', 'Tarea iniciada automaticamente por el bot de preinformes.', usuario);
}

async function playTarea(tareaId, estadoActual, observacion, usuario = '') {
    const estado = String(estadoActual || '').toUpperCase();
    const accion = estado.includes('PAUS') ? 'Reanudar' : 'Iniciar';
    return cambiarEstadoTarea(tareaId, accion, observacion, usuario);
}

async function pausarTarea(tareaId, observacion, usuario = '') {
    const config = getApiConfig(usuario);

    if (!apiConfigured('pausePath', usuario)) {
        return { configured: false, tareaId, accion: 'pausar', observacion };
    }

    if (!config.pauseMotivoId) {
        throw new Error('Falta TASKS_API_PAUSE_MOTIVO_ID para pausar tareas en Telcos.');
    }

    return callApi('pausePath', { tareaId }, {
        usuario,
        method: 'PATCH',
        body: {
            motivoId: Number(config.pauseMotivoId)
        }
    });
}

async function cerrarTarea(tareaId, observacion, usuario = '') {
    const config = getApiConfig(usuario);

    if (!apiConfigured('closePath', usuario)) {
        return { configured: false, tareaId, accion: 'cerrar', observacion };
    }

    if (!config.finalTipoId) {
        throw new Error('Falta TASKS_API_FINAL_TIPO_ID para finalizar tareas en Telcos.');
    }

    return callApi('closePath', { tareaId }, {
        usuario,
        method: 'PATCH',
        body: {
            tiposTareaIdFinal: Number(config.finalTipoId),
            observacion
        }
    });
}

async function subirArchivoTarea(tareaId, filePath, usuario = '') {
    const config = getApiConfig(usuario);

    if (!apiConfigured('uploadPath', usuario)) {
        return { configured: false, tareaId, accion: 'subir_archivo', filePath };
    }

    if (typeof fetch !== 'function' || typeof FormData !== 'function' || typeof Blob !== 'function') {
        throw new Error('La version de Node no permite multipart/form-data nativo. Usa Node 18+.');
    }

    const fileBuffer = await fs.readFile(filePath);
    const form = new FormData();
    const filename = path.basename(filePath);
    form.append(
        config.uploadField,
        new Blob([fileBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }),
        filename
    );

    const baseUrl = config.baseUrl.replace(/\/$/, '');
    const uploadPath = replaceParams(config.uploadPath, { tareaId });
    const response = await fetch(baseUrl + uploadPath, {
        method: 'POST',
        headers: {
            empresaId: config.empresaId,
            Authorization: 'Bearer ' + config.token
        },
        body: form
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

    if (!response.ok) {
        throw new Error('API de tareas respondio ' + response.status + ' al subir archivo: ' + JSON.stringify(data));
    }

    return {
        configured: true,
        tareaId,
        filename,
        response: data
    };
}

async function listarMotivos(accion = 'Pausa', usuario = '') {
    if (!apiConfigured('motivesPath', usuario)) {
        return {
            configured: false,
            accion,
            motivos: [
                { motivoId: 1, nombreMotivo: 'Falta de materiales' },
                { motivoId: 2, nombreMotivo: 'Condiciones climaticas' }
            ]
        };
    }

    const payload = await callApi('motivesPath', { accion }, { usuario });
    const motivos = payload && (payload.payload || payload.data || payload.motivos || payload);

    return {
        configured: true,
        accion,
        motivos: Array.isArray(motivos) ? motivos : []
    };
}

async function obtenerDetalleTarea(tareaId, usuario) {
    if (apiConfigured('detailPath', usuario)) {
        const payload = await callApi('detailPath', { tareaId, usuario });
        const rawTask = payload && (payload.payload || payload.data || payload.tarea || payload);
        const task = normalizeTask(rawTask, usuario);

        if (!task.id) {
            throw createApiError('Tarea no encontrada o sin acceso en Telcos: ' + tareaId, 404);
        }

        return {
            configured: true,
            tarea: {
                ...task,
                formulario: classifyForm(task)
            }
        };
    }

    const mockTask = buildMockTasks(usuario || 'jcedeno').find((task) => task.id === tareaId) || buildMockTasks(usuario || 'jcedeno')[0];
    return {
        configured: false,
        tarea: {
            ...mockTask,
            id: tareaId || mockTask.id,
            numero: tareaId || mockTask.numero,
            formulario: classifyForm(mockTask)
        }
    };
}

async function sincronizarAsignadas(usuario, estado, options = {}) {
    const estadoFiltro = estado || getApiConfig(usuario).defaultEstado;
    const { configured, tareas, limitValues } = await listarTareasPorUsuario(usuario, estadoFiltro, options);
    const acciones = [];
    const tareasFinales = [];
    const config = getApiConfig(usuario);

    if (configured && tareas.some(isAssigned) && !config.pauseMotivoId) {
        throw new Error('Falta TASKS_API_PAUSE_MOTIVO_ID. No se inicio ninguna tarea para evitar cambios parciales.');
    }

    for (const tarea of tareas) {
        if (isAssigned(tarea)) {
            await aceptarTarea(tarea.id, usuario);
            await pausarTarea(tarea.id, 'Pausada automaticamente por el bot de preinformes.', usuario);
            acciones.push({
                tareaId: tarea.id,
                accion: 'iniciada_y_pausada'
            });
            tareasFinales.push({ ...tarea, estado: 'PAUSADA', formulario: classifyForm(tarea) });
        } else {
            tareasFinales.push({ ...tarea, formulario: classifyForm(tarea) });
        }
    }

    return {
        configured,
        usuario,
        estado: estadoFiltro,
        limitValues,
        total: tareasFinales.length,
        acciones,
        tareas: tareasFinales
    };
}

module.exports = {
    cerrarTarea,
    classifyForm,
    listarMotivos,
    listarTareasPorUsuario,
    obtenerDetalleTarea,
    pausarTarea,
    playTarea,
    subirArchivoTarea,
    sincronizarAsignadas,
    normalizeLimitValues
};
