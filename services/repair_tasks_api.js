require('dotenv').config();

const settings = require('../config/settings');
const {
    getTokenEnvCandidates,
    shouldRequireUserScopedToken
} = require('./userApiProfiles.service');

function getRepairConfig(usuario = '') {
    const current = settings.getSettings(usuario);
    return {
        baseUrl: current.repair_api_base_url,
        token: current.repair_api_token,
        createPath: current.repair_api_path || '/tareas',
        empresaId: current.repair_empresa_id || 10,
        origenId: current.repair_origen_id || 5,
        claseId: current.repair_clase_id || 191,
        loginUsuario: current.repair_login_usuario || '',
        scheduleOffsetMinutes: Number(process.env.REPAIR_SCHEDULE_OFFSET_MINUTES || 5)
    };
}

function normalizeTarget(value) {
    return String(value || '').trim().replace(/^\/+/, '').toLowerCase();
}

function applyObservationTemplate(template, target, values = {}) {
    const normalizedTarget = normalizeTarget(target);
    const normalizedValues = {
        target: normalizedTarget,
        target_upper: normalizedTarget.toUpperCase(),
        department: normalizeTarget(values.department),
        profile: String(values.profile || '').trim().toUpperCase()
    };
    return String(template || '{target}')
        .replace(/\{target\}/g, normalizedValues.target)
        .replace(/\{target_upper\}/g, normalizedValues.target_upper)
        .replace(/\{department\}/g, normalizedValues.department)
        .replace(/\{profile\}/g, normalizedValues.profile);
}

function buildAdminSpecialTaskPayload(definition, target, values = {}) {
    const observation = applyObservationTemplate(definition.observation_template, target, values);
    return {
        employee_code: null,
        employee_name: null,
        employee_email: null,
        asset_type: 'special_admin_task',
        asset_label: definition.asset_label,
        request_kind: definition.key,
        task_id: Number(definition.task_id),
        brand: null,
        model: null,
        serial: null,
        asset_description: null,
        damage_description: observation,
        custom_observacion: observation,
        assignment_login_usuario: definition.assignment_login_usuario || null,
        assignment_ciudad: definition.assignment_ciudad || null,
        assignment_departamento: definition.assignment_departamento || null
    };
}

function buildUrl(config) {
    const base = String(config.baseUrl || '').replace(/\/$/, '');
    const path = String(config.createPath || '/tareas');
    return base + (path.startsWith('/') ? path : '/' + path);
}

function buildFechaHoraEjecucion(config) {
    const date = new Date(Date.now() + (config.scheduleOffsetMinutes || 5) * 60 * 1000);
    const pad = (value) => String(value).padStart(2, '0');
    return [
        pad(date.getDate()),
        pad(date.getMonth() + 1),
        date.getFullYear()
    ].join('/') + ' ' + [
        pad(date.getHours()),
        pad(date.getMinutes()),
        pad(date.getSeconds())
    ].join(':');
}

function buildObservacion(payload) {
    if (payload.custom_observacion) {
        return String(payload.custom_observacion).trim();
    }

    return String(payload.damage_description || '').trim();
}

function buildRepairTaskApiBody(payload, config = getRepairConfig()) {
    const body = {
        origenId: config.origenId,
        claseId: config.claseId,
        tareaId: payload.task_id,
        asignacion: {
            empresaIdAsignado: config.empresaId,
            loginUsuario: payload.assignment_login_usuario || config.loginUsuario,
            nombreCuadrilla: ''
        },
        elementoId: null,
        observacion: buildObservacion(payload),
        cliente: {
            login: '',
            loginAux: ''
        },
        cierreInmediato: 'N',
        tareaPadreId: null,
        fechaHoraEjecucion: buildFechaHoraEjecucion(config)
    };

    if (payload.assignment_ciudad) {
        body.asignacion.ciudad = payload.assignment_ciudad;
    }
    if (payload.assignment_departamento) {
        body.asignacion.departamento = payload.assignment_departamento;
    }

    return body;
}

function extractRepairId(data) {
    if (typeof data === 'string') {
        return data.trim() || null;
    }

    const nested = data && typeof data.data === 'object' ? data.data : {};
    const payload = data && typeof data.payload === 'object' ? data.payload : {};
    const candidates = [
        data && data.id,
        data && data.task_id,
        data && data.repair_id,
        data && data.tareaId,
        data && data.numeroTarea,
        nested && nested.numeroTarea,
        nested && nested.id,
        nested && nested.task_id,
        nested && nested.tareaId,
        payload && payload.numeroTarea,
        payload && payload.id,
        payload && payload.task_id,
        payload && payload.tareaId
    ];

    const value = candidates.find((candidate) => candidate !== undefined && candidate !== null && candidate !== '');
    return value === undefined ? null : String(value);
}

function summarizeApiErrorPayload(data) {
    if (!data) {
        return '';
    }

    if (typeof data === 'string') {
        return data.replace(/\s+/g, ' ').trim().slice(0, 240);
    }

    if (typeof data !== 'object') {
        return String(data).replace(/\s+/g, ' ').trim().slice(0, 240);
    }

    const payload = typeof data.payload === 'object' && data.payload ? data.payload : {};
    const nested = typeof data.data === 'object' && data.data ? data.data : {};
    const candidates = [
        data.message,
        data.msg,
        data.error,
        data.detail,
        data.detalle,
        data.descripcion,
        payload.message,
        payload.msg,
        payload.error,
        payload.detail,
        payload.detalle,
        nested.message,
        nested.msg,
        nested.error,
        nested.detail,
        nested.detalle
    ];
    const value = candidates.find((candidate) => candidate !== undefined && candidate !== null && String(candidate).trim() !== '');

    return value ? String(value).replace(/\s+/g, ' ').trim().slice(0, 240) : '';
}

async function createRepairTask(payload, usuario = '') {
    const config = getRepairConfig(usuario);
    if (!config.token && shouldRequireUserScopedToken('REPAIR_API', usuario)) {
        const error = new Error('Falta configurar ' + getTokenEnvCandidates('REPAIR_API', usuario).join(' o ') + ' para crear tareas especiales CERT con este usuario.');
        error.statusCode = 503;
        throw error;
    }
    if (!config.baseUrl || !config.token || !config.createPath) {
        const error = new Error('Falta configurar REPAIR_API_BASE_URL, REPAIR_API_TOKEN o REPAIR_API_PATH para crear tareas especiales CERT.');
        error.statusCode = 503;
        throw error;
    }
    if (typeof fetch !== 'function') {
        throw new Error('La version de Node no tiene fetch global. Usa Node 18+ o instala un cliente HTTP.');
    }

    const response = await fetch(buildUrl(config), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            empresaId: String(config.empresaId),
            Authorization: 'Bearer ' + config.token
        },
        body: JSON.stringify(buildRepairTaskApiBody(payload, config))
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await response.json() : await response.text();
    if (!response.ok) {
        const apiSummary = summarizeApiErrorPayload(data);
        const error = new Error('La API de reparacion respondio con estado ' + response.status + (apiSummary ? ': ' + apiSummary : '') + '.');
        error.statusCode = response.status;
        error.payload = data;
        error.apiResponseSummary = apiSummary;
        throw error;
    }

    const repairId = extractRepairId(data);
    if (!repairId) {
        const error = new Error('La API de reparacion no devolvio un identificador valido.');
        error.statusCode = 502;
        error.payload = data;
        throw error;
    }
    return repairId;
}

async function executeRepairTask(payload, usuario = '') {
    return createRepairTask(payload, usuario);
}

module.exports = {
    applyObservationTemplate,
    buildAdminSpecialTaskPayload,
    buildRepairTaskApiBody,
    createRepairTask,
    create_repair_task: createRepairTask,
    executeRepairTask,
    extractRepairId,
    summarizeApiErrorPayload,
    getRepairConfig
};
