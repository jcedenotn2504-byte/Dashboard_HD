require('dotenv').config();
const {
    getUserScopedToken,
    getUserScopedValue,
    splitCsv
} = require('../services/userApiProfiles.service');

function getAdminIds() {
    const configured = process.env.ADMIN_IDS || process.env.TASKS_ADMIN_IDS || '';
    const fallback = process.env.TASKS_ALLOWED_USERS || process.env.TASKS_ALLOWED_USER || process.env.TASKS_DEFAULT_USER || '';
    return splitCsv(configured || fallback).map((value) => value.toLowerCase());
}

function normalizeAdminId(value) {
    return String(value || '').trim().toLowerCase();
}

function isAdminId(value) {
    const normalized = normalizeAdminId(value);
    if (!normalized) {
        return false;
    }
    return getAdminIds().includes(normalized);
}

function getSettings(usuario = '') {
    return {
        admin_ids: getAdminIds(),
        repair_api_base_url: getUserScopedValue('REPAIR_API', usuario, 'BASE_URL', process.env.REPAIR_API_BASE_URL || process.env.AUTO_TASKS_API_BASE_URL || ''),
        repair_api_token: getUserScopedToken('REPAIR_API', usuario, process.env.REPAIR_API_TOKEN || process.env.AUTO_TASKS_API_TOKEN || ''),
        repair_api_path: getUserScopedValue('REPAIR_API', usuario, 'PATH', process.env.REPAIR_API_PATH || process.env.AUTO_TASKS_API_PATH || '/tareas'),
        repair_empresa_id: Number(getUserScopedValue('REPAIR_API', usuario, 'EMPRESA_ID', process.env.REPAIR_EMPRESA_ID || process.env.AUTO_TASKS_API_EMPRESA_ID || 10)),
        repair_origen_id: Number(getUserScopedValue('REPAIR_API', usuario, 'ORIGEN_ID', process.env.REPAIR_ORIGEN_ID || 5)),
        repair_clase_id: Number(getUserScopedValue('REPAIR_API', usuario, 'CLASE_ID', process.env.REPAIR_CLASE_ID || 191)),
        repair_login_usuario: getUserScopedValue('REPAIR_API', usuario, 'LOGIN_USUARIO', process.env.REPAIR_LOGIN_USUARIO || '')
    };
}

module.exports = {
    getAdminIds,
    getSettings,
    isAdminId,
    normalizeAdminId
};
