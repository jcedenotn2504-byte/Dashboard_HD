require('dotenv').config();

const fs = require('fs').promises;
const path = require('path');
const {
    getTokenEnvCandidates,
    getUserScopedToken,
    getUserScopedValue,
    shouldRequireUserScopedToken
} = require('./userApiProfiles.service');

const BASE_TASK_TYPE_ID = 12474;
const DEFAULT_ADMIN_ASSIGNMENT = {
    login: 'cvalle',
    ciudad: 'Guayaquil',
    departamento: 'Seguridad Logica',
    responsable: 'Carlos Valle'
};
const PROFILE_OBSERVATION_PREFIX = process.env.AUTO_TASKS_PROFILE_OBSERVATION_PREFIX || 'vpngroups';
const auditLogPath = path.join(__dirname, '..', 'data', 'auditoria_tareas_cert.jsonl');

const ACTION_LABELS = {
    perfil: 'Perfiles de Usuario',
    desbloquear: 'Desbloquear Usuario',
    habilitar: 'Habilitar Usuario',
    'agregar-token': 'Asignar Token Usuario',
    'resetear-token': 'Resetear Token Usuario',
    'quitar-token': 'Quitar Token Usuario',
    'agregar-vpn': 'Agregar usuario VPN',
    'quitar-vpn': 'Quitar usuario VPN',
    'agregar-lan': 'Agregar usuario LAN'
};

function getConfig(usuario = '') {
    const useRepairConfig = Boolean(process.env.REPAIR_API_BASE_URL || process.env.REPAIR_API_PATH || process.env.REPAIR_API_TOKEN);
    const baseUrl = useRepairConfig ? process.env.REPAIR_API_BASE_URL : process.env.AUTO_TASKS_API_BASE_URL || process.env.TASKS_API_BASE_URL;
    const token = useRepairConfig ? process.env.REPAIR_API_TOKEN : process.env.AUTO_TASKS_API_TOKEN || process.env.TASKS_API_TOKEN;
    const empresaId = useRepairConfig ? process.env.REPAIR_EMPRESA_ID || '10' : process.env.TASKS_API_EMPRESA_ID || '10';

    return {
        baseUrl: getUserScopedValue('REPAIR_API', usuario, 'BASE_URL', baseUrl),
        token: getUserScopedToken('REPAIR_API', usuario, token),
        empresaId: getUserScopedValue('REPAIR_API', usuario, 'EMPRESA_ID', empresaId),
        createPath: getUserScopedValue('REPAIR_API', usuario, 'PATH', useRepairConfig ? process.env.REPAIR_API_PATH : process.env.AUTO_TASKS_API_PATH),
        origenId: getUserScopedValue('REPAIR_API', usuario, 'ORIGEN_ID', process.env.REPAIR_ORIGEN_ID || '5'),
        claseId: getUserScopedValue('REPAIR_API', usuario, 'CLASE_ID', process.env.REPAIR_CLASE_ID || '191'),
        loginUsuario: getUserScopedValue('REPAIR_API', usuario, 'LOGIN_USUARIO', process.env.REPAIR_LOGIN_USUARIO || ''),
        profileTaskId: process.env.REPAIR_PROFILE_TASK_ID || process.env.AUTO_TASKS_PROFILE_TASK_ID || String(BASE_TASK_TYPE_ID),
        unlockTaskId: process.env.REPAIR_UNLOCK_TASK_ID || '12475',
        enableUserTaskId: process.env.REPAIR_ENABLE_USER_TASK_ID || '14581',
        assignTokenTaskId: process.env.REPAIR_ASSIGN_TOKEN_TASK_ID || '12438',
        resetTokenTaskId: process.env.REPAIR_RESET_TOKEN_TASK_ID || '12440',
        removeTokenTaskId: process.env.REPAIR_REMOVE_TOKEN_TASK_ID || '12439',
        assignedLogin: getUserScopedValue('REPAIR_API', usuario, 'UNLOCK_LOGIN_USUARIO', process.env.REPAIR_UNLOCK_LOGIN_USUARIO || DEFAULT_ADMIN_ASSIGNMENT.login),
        ciudad: getUserScopedValue('REPAIR_API', usuario, 'UNLOCK_CIUDAD', process.env.REPAIR_UNLOCK_CIUDAD || DEFAULT_ADMIN_ASSIGNMENT.ciudad),
        departamento: getUserScopedValue('REPAIR_API', usuario, 'UNLOCK_DEPARTAMENTO', process.env.REPAIR_UNLOCK_DEPARTAMENTO || DEFAULT_ADMIN_ASSIGNMENT.departamento),
        responsableVisible: getUserScopedValue('REPAIR_API', usuario, 'UNLOCK_RESPONSABLE', process.env.REPAIR_UNLOCK_RESPONSABLE || DEFAULT_ADMIN_ASSIGNMENT.responsable)
    };
}

function normalizeTarget(value) {
    return String(value || '').trim().replace(/^\/+/, '');
}

function validarUsuarioTarget(target) {
    return /^[A-Za-z0-9._-]+$/.test(normalizeTarget(target));
}

function extraerTargetPerfilVPN(input) {
    const text = String(input || '').trim();
    const reservedWords = new Set(['perfil', 'perfiles', 'vpn', 'vpnuser', 'vpngroups', 'vpngruops']);

    if (!text) {
        return '';
    }

    const match = text.match(/^(?:perfil|perfiles|vpn|vpnuser|vpngroups|vpngruops)\s*:?\s*\/?([A-Za-z0-9._-]+)$/i)
        || text.match(/^\/?([A-Za-z0-9._-]+)$/);

    if (!match) {
        return '';
    }

    const target = normalizeTarget(match[1]);
    return reservedWords.has(target.toLowerCase()) ? '' : target;
}


function getAdminActionDefinition(accion, config = getConfig()) {
    const definitions = {
        desbloquear: {
            taskId: config.unlockTaskId,
            observaciones: 'desbloquear:{target}',
            tarea: 'Desbloquear Usuario'
        },
        habilitar: {
            taskId: config.enableUserTaskId,
            observaciones: 'enableuser:{target}',
            tarea: 'Habilitar Usuario'
        },
        'agregar-token': {
            taskId: config.assignTokenTaskId,
            observaciones: 'addtoken:{target}',
            tarea: 'Asignar Token Usuario'
        },
        'resetear-token': {
            taskId: config.resetTokenTaskId,
            observaciones: 'resettoken:{target}',
            tarea: 'Resetear Token Usuario'
        },
        'quitar-token': {
            taskId: config.removeTokenTaskId,
            observaciones: 'removetoken:{target}',
            tarea: 'Quitar Token Usuario'
        }
    };

    return definitions[accion] || {
        taskId: config.profileTaskId,
        observaciones: '',
        tarea: ACTION_LABELS[accion] || 'Tarea automatica CERT'
    };
}

function buildAdminObservation(template, target) {
    if (!template) {
        return '';
    }

    return template.replace('{target}', normalizeTarget(target));
}

function buildDetalle({ accion, target, targets = [], opciones = [], usuarioSolicitante }) {
    const label = ACTION_LABELS[accion] || accion || 'Tarea automatica';
    const targetText = target ? '/' + normalizeTarget(target) : '/{target}';
    const extraTargets = targets.slice(1).filter(Boolean).map((item) => '/' + normalizeTarget(item));
    const extra = [
        extraTargets.length ? 'Datos adicionales: ' + extraTargets.join(', ') : '',
        opciones.length ? 'Opcion: ' + opciones.join(', ') : '',
        usuarioSolicitante ? 'Solicitado por: ' + usuarioSolicitante : ''
    ].filter(Boolean).join(' | ');

    return label + ' ' + targetText + (extra ? ' | ' + extra : '');
}

function buildPayload(input) {
    const config = getConfig(input.usuarioSolicitante);
    const cleanTarget = normalizeTarget(input.target);
    const actionDefinition = getAdminActionDefinition(input.accion, config);
    const taskId = Number(actionDefinition.taskId);
    const observaciones = input.observaciones || buildAdminObservation(actionDefinition.observaciones, cleanTarget);

    return {
        tareaId: taskId,
        tiposTareaId: taskId,
        origenId: Number(config.origenId),
        claseId: Number(config.claseId),
        loginUsuario: config.loginUsuario,
        ciudad: config.ciudad,
        departamento: config.departamento,
        usuarioAsignado: config.assignedLogin,
        loginUsuarioAsignado: config.assignedLogin,
        nombreUsuarioAsignado: config.responsableVisible,
        responsableVisible: config.responsableVisible,
        clase: 'Requerimientos entre areas',
        proceso: 'CERT - Procesos Automaticos',
        tarea: actionDefinition.tarea,
        accion: input.accion,
        target: cleanTarget,
        targets: Array.isArray(input.targets) ? input.targets : [],
        opciones: Array.isArray(input.opciones) ? input.opciones : [],
        usuarioSolicitante: input.usuarioSolicitante || '',
        detalle: buildDetalle({ ...input, target: cleanTarget }),
        observaciones
    };
}

function buildPerfilVPNPayload(target, usuarioSolicitante = '') {
    const config = getConfig(usuarioSolicitante);
    const cleanTarget = normalizeTarget(target);
    const observaciones = PROFILE_OBSERVATION_PREFIX + ':' + cleanTarget;
    const taskId = Number(config.profileTaskId);

    return {
        tareaId: taskId,
        tiposTareaId: taskId,
        origenId: Number(config.origenId),
        claseId: Number(config.claseId),
        loginUsuario: config.loginUsuario,
        ciudad: config.ciudad,
        departamento: config.departamento,
        usuarioAsignado: config.assignedLogin,
        loginUsuarioAsignado: config.assignedLogin,
        nombreUsuarioAsignado: config.responsableVisible,
        responsableVisible: config.responsableVisible,
        clase: 'Requerimientos entre areas',
        proceso: 'CERT - Procesos Automaticos',
        tarea: 'VPN - Remover usuario de un perfil',
        accion: 'perfil-vpn',
        target: cleanTarget,
        usuarioSolicitante,
        observaciones,
        detalle: 'Consulta/asignacion de perfiles VPN para ' + cleanTarget
    };
}

async function appendAuditLog(entry) {
    await fs.mkdir(path.dirname(auditLogPath), { recursive: true });
    await fs.appendFile(auditLogPath, JSON.stringify({
        ...entry,
        fecha: entry.fecha || new Date().toISOString()
    }) + '\n', 'utf8');
}

function extractGeneratedId(responseData) {
    const candidates = [
        responseData && responseData.id,
        responseData && responseData.tareaId,
        responseData && responseData.numeroTarea,
        responseData && responseData.payload && responseData.payload.id,
        responseData && responseData.payload && responseData.payload.tareaId,
        responseData && responseData.data && responseData.data.id,
        responseData && responseData.data && responseData.data.tareaId
    ];

    return candidates.find((value) => value !== undefined && value !== null && value !== '') || null;
}

async function postTelcos(payload, usuario = '') {
    const config = getConfig(usuario);

    if (!config.token && shouldRequireUserScopedToken('REPAIR_API', usuario)) {
        const error = new Error('Falta configurar ' + getTokenEnvCandidates('REPAIR_API', usuario).join(' o ') + ' para crear tareas CERT con este usuario.');
        error.statusCode = 503;
        throw error;
    }

    if (!config.baseUrl || !config.token || !config.createPath) {
        const error = new Error('Falta configurar REPAIR_API_BASE_URL, REPAIR_API_TOKEN o REPAIR_API_PATH para crear tareas CERT en Telcos.');
        error.statusCode = 503;
        throw error;
    }

    if (typeof fetch !== 'function') {
        throw new Error('La version de Node no tiene fetch global. Usa Node 18+.');
    }

    const response = await fetch(config.baseUrl.replace(/\/$/, '') + config.createPath, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            empresaId: config.empresaId,
            Authorization: 'Bearer ' + config.token
        },
        body: JSON.stringify(payload)
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

    if (!response.ok) {
        const error = new Error('Telcos respondio ' + response.status + ' al crear la tarea CERT.');
        error.statusCode = response.status;
        error.telcosResponse = data;
        throw error;
    }

    return data;
}

async function crearTareaAutomatica(input) {
    const payload = buildPayload(input);
    const response = await postTelcos(payload, input.usuarioSolicitante);

    return {
        configured: true,
        payload,
        response,
        generatedId: extractGeneratedId(response),
        usuarioSolicitante: payload.usuarioSolicitante || input.usuarioSolicitante || ''
    };
}

async function crearTareaPerfilVPN(target, usuarioSolicitante = '') {
    const cleanTarget = normalizeTarget(target);

    if (!cleanTarget) {
        const error = new Error('Indica el usuario Telcos. Ejemplo: perfil jcmorales.');
        error.statusCode = 400;
        throw error;
    }

    if (!validarUsuarioTarget(cleanTarget)) {
        const error = new Error('Usuario invalido. Usa solo letras, numeros, punto, guion o guion bajo.');
        error.statusCode = 400;
        throw error;
    }

    const payload = buildPerfilVPNPayload(cleanTarget, usuarioSolicitante);
    let auditEntry = {
        tipo: 'perfil-vpn',
        usuarioSolicitante,
        target: cleanTarget,
        payload
    };

    try {
        const response = await postTelcos(payload, usuarioSolicitante);
        const generatedId = extractGeneratedId(response);
        auditEntry = {
            ...auditEntry,
            estado: 'OK',
            respuestaTelcos: response,
            idGenerado: generatedId
        };
        await appendAuditLog(auditEntry);

        return {
            msg: 'Listo, se creó la tarea para consultar/asignar perfiles VPN del usuario ' + cleanTarget + '.',
            payload,
            response,
            generatedId,
            usuarioSolicitante: payload.usuarioSolicitante || usuarioSolicitante || ''
        };
    } catch (error) {
        auditEntry = {
            ...auditEntry,
            estado: 'ERROR',
            error: error.message,
            respuestaTelcos: error.telcosResponse || null
        };
        await appendAuditLog(auditEntry).catch(() => {});
        console.error('[CERT perfil-vpn]', {
            target: cleanTarget,
            usuarioSolicitante,
            error: error.message
        });
        throw error;
    }
}

module.exports = {
    buildPayload,
    buildPerfilVPNPayload,
    crearTareaAutomatica,
    crearTareaPerfilVPN,
    extraerTargetPerfilVPN,
    validarUsuarioTarget
};
