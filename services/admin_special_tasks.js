const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const pool = require('../db');
const settings = require('../config/settings');
const logger = require('./logger.service');
const repairTasksApi = require('./repair_tasks_api');
const { hasEnvValue, isTruthy } = require('./userApiProfiles.service');

const adminTasksPath = path.join(__dirname, '..', 'data', 'admin_special_tasks.json');
const casesFallbackPath = path.join(__dirname, '..', 'data', 'cases.json');
const VPN_GROUPS_INVALID_TARGETS = new Set([
    'a',
    'al',
    'de',
    'del',
    'el',
    'en',
    'la',
    'las',
    'los',
    'para',
    'perfil',
    'un',
    'una',
    'usuario'
]);

let cachedAdminTasks = null;
let casesTableReady = false;
let casesFileFallback = false;

class AdminSpecialTaskDefinition {
    constructor(item = {}) {
        this.key = String(item.key || '').trim();
        this.enabled = item.enabled === true;
        this.task_id = Number.parseInt(item.task_id, 10) || 0;
        const taskIdEnvOverrides = {
            assign_vpn_profile: 'REPAIR_ASSIGN_VPN_PROFILE_TASK_ID',
            assign_lan_profile: 'REPAIR_ASSIGN_LAN_PROFILE_TASK_ID',
            remove_token: 'REPAIR_REMOVE_TOKEN_TASK_ID',
            remove_vpn_profile: 'REPAIR_REMOVE_VPN_PROFILE_TASK_ID',
            remove_lan_profile: 'REPAIR_REMOVE_LAN_PROFILE_TASK_ID'
        };
        const envName = taskIdEnvOverrides[this.key];
        const envId = envName ? process.env[envName] : '';
        if (envId && envId !== '0') {
            this.task_id = Number.parseInt(envId, 10) || this.task_id;
        }
        this.asset_label = String(item.asset_label || 'gestion especial');
        this.trigger_patterns = Array.isArray(item.trigger_patterns)
            ? item.trigger_patterns.map((pattern) => String(pattern || '').trim()).filter(Boolean)
            : [];
        this.observation_template = String(item.observation_template || '{target}');
        this.success_title = String(item.success_title || this.key);
        this.case_subject_prefix = String(item.case_subject_prefix || this.key.toUpperCase());
        this.case_status = String(item.case_status || `${this.key}_task`);
        this.assignment_login_usuario = String(item.assignment_login_usuario || '').trim();
        this.assignment_ciudad = String(item.assignment_ciudad || '').trim();
        this.assignment_departamento = String(item.assignment_departamento || '').trim();
    }
}

class AdminSpecialTaskMatch {
    constructor(definition, target) {
        this.definition = definition;
        this.target = target;
    }
}

function normalizeTarget(value) {
    return String(value || '').trim().replace(/^\/+/, '').replace(/\s+/g, ' ').toLowerCase();
}

function validateTarget(target) {
    const normalized = normalizeTarget(target);
    if (!normalized) {
        const error = new Error('El campo target es obligatorio.');
        error.statusCode = 400;
        throw error;
    }
    if (!/^[a-z0-9._-]+$/i.test(normalized)) {
        const error = new Error('Usuario invalido. Usa solo letras, numeros, punto, guion o guion bajo.');
        error.statusCode = 400;
        throw error;
    }
    return normalized;
}

function ensureTaskId(definition) {
    if (!definition || !Number.isFinite(definition.task_id) || definition.task_id <= 0) {
        const error = new Error('La tarea no tiene task_id configurado');
        error.statusCode = 400;
        throw error;
    }
}

function readCatalogPayload() {
    try {
        return JSON.parse(fs.readFileSync(adminTasksPath, 'utf8'));
    } catch (error) {
        logger.logError('No se pudo cargar el catalogo de tareas especiales', {
            error: error.message,
            path: adminTasksPath
        }).catch(() => {});
        return { special_tasks: [] };
    }
}

function loadDefinitions() {
    if (cachedAdminTasks) {
        return cachedAdminTasks;
    }

    const parsed = readCatalogPayload();
    const tasks = Array.isArray(parsed.special_tasks) ? parsed.special_tasks : [];
    cachedAdminTasks = tasks
        .map((item) => new AdminSpecialTaskDefinition(item))
        .filter((definition) => definition.key && definition.trigger_patterns.length > 0);
    return cachedAdminTasks;
}

async function loadAdminSpecialTasks() {
    return loadDefinitions();
}

function reloadAdminSpecialTasks() {
    cachedAdminTasks = null;
    return loadDefinitions();
}

function getEnabledAdminSpecialTasksSync() {
    return loadDefinitions().filter((task) => task.enabled === true);
}

async function getEnabledAdminSpecialTasks() {
    return getEnabledAdminSpecialTasksSync();
}

function getAdminSpecialTaskByKeySync(key) {
    return loadDefinitions().find((task) => task.key === key);
}

async function getAdminSpecialTaskByKey(key) {
    return getAdminSpecialTaskByKeySync(key);
}

function compilePattern(pattern) {
    const jsPattern = String(pattern || '').replace(/\(\?P<([A-Za-z_][A-Za-z0-9_]*)>/g, '(?<$1>');
    try {
        return new RegExp(jsPattern, 'i');
    } catch (error) {
        logger.logError('Patron invalido en catalogo de tareas especiales', {
            pattern,
            error: error.message
        }).catch(() => {});
        return null;
    }
}

function isInvalidTarget(definition, target) {
    if (!target) {
        return true;
    }
    if (!/^[a-z0-9._-]+$/i.test(target)) {
        return true;
    }
    if (definition.key === 'vpn_groups' && VPN_GROUPS_INVALID_TARGETS.has(target)) {
        return true;
    }
    return false;
}

function detectAdminSpecialTaskRequest(text) {
    const q = String(text || '').trim();
    if (!q) {
        return null;
    }

    for (const definition of loadDefinitions()) {
        if (!definition.enabled) {
            continue;
        }

        for (const pattern of definition.trigger_patterns) {
            const regex = compilePattern(pattern);
            if (!regex) {
                continue;
            }
            const match = regex.exec(q);
            if (!match) {
                continue;
            }
            const target = normalizeTarget((match.groups && match.groups.target) || match[1] || '');
            if (isInvalidTarget(definition, target)) {
                continue;
            }
            return new AdminSpecialTaskMatch(definition, target);
        }
    }

    return null;
}

function detect_admin_special_task_request(text) {
    return detectAdminSpecialTaskRequest(text);
}

function resolveRequesterId(req) {
    return (
        req.sessionUser
        || req.user && req.user.usuario
        || req.user && req.user.id
        || req.body && (req.body.admin_id || req.body.adminId || req.body.usuarioSolicitante || req.body.usuario)
        || req.query && (req.query.admin_id || req.query.adminId || req.query.usuarioSolicitante || req.query.usuario)
        || req.headers['x-admin-id']
        || req.headers['x-session-user']
        || ''
    );
}

function assertAdminUser(adminId) {
    return settings.normalizeAdminId(adminId) || 'dashboard';
}

function resolveRepairCredentialUser(adminId) {
    if (process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER) {
        return settings.normalizeAdminId(process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER);
    }

    const requesterId = settings.normalizeAdminId(adminId);
    const useRequesterToken = process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN;
    if (hasEnvValue(useRequesterToken)) {
        return isTruthy(useRequesterToken) ? requesterId : '';
    }

    return requesterId;
}

async function ensureCasesFallbackFile() {
    await fsp.mkdir(path.dirname(casesFallbackPath), { recursive: true });
    try {
        await fsp.access(casesFallbackPath);
    } catch {
        await fsp.writeFile(casesFallbackPath, '[]', 'utf8');
    }
}

async function ensureCasesTable() {
    if (casesTableReady || casesFileFallback) {
        return;
    }

    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS cases (
                id SERIAL PRIMARY KEY,
                requester_id TEXT,
                employee_code TEXT,
                subject TEXT NOT NULL,
                description TEXT,
                external_case_id TEXT,
                status TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `);
        await pool.query('ALTER TABLE cases ADD COLUMN IF NOT EXISTS requester_id TEXT');
        casesTableReady = true;
    } catch (error) {
        casesFileFallback = true;
        await ensureCasesFallbackFile();
        await logger.logError('No se pudo preparar tabla cases; usando fallback local JSON', {
            error: error.message
        }).catch(() => {});
    }
}

async function readFallbackCases() {
    await ensureCasesFallbackFile();
    const content = await fsp.readFile(casesFallbackPath, 'utf8');
    return JSON.parse(content || '[]');
}

async function writeFallbackCases(rows) {
    await ensureCasesFallbackFile();
    await fsp.writeFile(casesFallbackPath, JSON.stringify(rows, null, 2), 'utf8');
}

async function saveLocalCaseRecord(entry) {
    await ensureCasesTable();

    if (casesFileFallback) {
        const rows = await readFallbackCases();
        const now = new Date().toISOString();
        const row = {
            id: Date.now(),
            requester_id: entry.requester_id || null,
            employee_code: entry.employee_code || null,
            subject: entry.subject,
            description: entry.description,
            external_case_id: entry.external_case_id,
            status: entry.status,
            created_at: now
        };
        rows.push(row);
        await writeFallbackCases(rows);
        return row;
    }

    const result = await pool.query(
        `
        INSERT INTO cases(requester_id, employee_code, subject, description, external_case_id, status)
        VALUES($1, $2, $3, $4, $5, $6)
        RETURNING *
        `,
        [
            entry.requester_id || null,
            entry.employee_code || null,
            entry.subject,
            entry.description,
            entry.external_case_id,
            entry.status
        ]
    );
    return result.rows[0];
}

function buildAssignment(definition) {
    return {
        login_usuario: definition.assignment_login_usuario || null,
        ciudad: definition.assignment_ciudad || null,
        departamento: definition.assignment_departamento || null
    };
}

async function executeAdminSpecialTask(key, target, options = {}) {
    const normalizedTarget = validateTarget(target);
    const requesterId = settings.normalizeAdminId(options.adminId || '') || 'dashboard';
    const credentialUser = resolveRepairCredentialUser(requesterId);
    const definition = await getAdminSpecialTaskByKey(key);
    if (!definition) {
        const error = new Error('Tarea especial no encontrada: ' + key);
        error.statusCode = 404;
        throw error;
    }
    if (!definition.enabled) {
        const error = new Error('La tarea especial no esta habilitada.');
        error.statusCode = 400;
        throw error;
    }
    ensureTaskId(definition);

    const templateValues = options.templateValues || {};
    const payload = repairTasksApi.buildAdminSpecialTaskPayload(definition, normalizedTarget, templateValues);
    await logger.logInfo('Ejecutando tarea especial', {
        key,
        requester_id: requesterId,
        credential_user: credentialUser || '',
        target: normalizedTarget,
        department: templateValues.department,
        profile: templateValues.profile,
        task_id: definition.task_id,
        custom_observacion: payload.custom_observacion
    });

    const repairId = await repairTasksApi.createRepairTask(payload, credentialUser);
    const description = payload.custom_observacion || payload.damage_description;
    const subject = `[${definition.case_subject_prefix}] ${options.subjectSuffix || normalizedTarget}`;
    const caseRecord = await saveLocalCaseRecord({
        requester_id: requesterId || null,
        employee_code: null,
        subject,
        description,
        external_case_id: repairId,
        status: definition.case_status
    });

    await logger.logInfo('Tarea especial creada', {
        key,
        requester_id: requesterId,
        credential_user: credentialUser || '',
        target: normalizedTarget,
        department: templateValues.department,
        profile: templateValues.profile,
        task_id: definition.task_id,
        external_case_id: repairId,
        case_id: caseRecord && caseRecord.id
    });

    const assignment = buildAssignment(definition);
    const assignmentText = [assignment.ciudad, assignment.departamento, assignment.login_usuario]
        .filter(Boolean)
        .join(' -> ');

    return {
        ok: true,
        title: definition.success_title,
        msg: `${definition.success_title} creada. ID: ${repairId}. Objetivo: ${normalizedTarget}` + (assignmentText ? `. Asignacion: ${assignmentText}` : ''),
        task_id: definition.task_id,
        external_case_id: repairId,
        target: normalizedTarget,
        requester_id: requesterId,
        credential_user: credentialUser || null,
        department: templateValues.department,
        profile: templateValues.profile,
        observation: description,
        subject,
        status: definition.case_status,
        assignment,
        state: 'waiting_question'
    };
}

async function executeAdminSpecialTaskMatch(taskMatch, options = {}) {
    if (!taskMatch || !taskMatch.definition) {
        const error = new Error('No se detecto una tarea especial valida.');
        error.statusCode = 400;
        throw error;
    }
    return executeAdminSpecialTask(taskMatch.definition.key, taskMatch.target, options);
}

module.exports = {
    AdminSpecialTaskDefinition,
    AdminSpecialTaskMatch,
    assertAdminUser,
    detectAdminSpecialTaskRequest,
    detect_admin_special_task_request,
    executeAdminSpecialTask,
    executeAdminSpecialTaskMatch,
    getAdminSpecialTaskByKey,
    getAdminSpecialTaskByKeySync,
    getEnabledAdminSpecialTasks,
    getEnabledAdminSpecialTasksSync,
    loadAdminSpecialTasks,
    normalizeTarget,
    reloadAdminSpecialTasks,
    resolveRepairCredentialUser,
    resolveRequesterId,
    saveLocalCaseRecord,
    validateTarget
};
