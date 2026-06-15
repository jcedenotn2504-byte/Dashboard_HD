function splitCsv(value) {
    return String(value || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
}

function isTruthy(value) {
    return /^(1|true|yes|on)$/i.test(String(value || '').trim());
}

function hasEnvValue(value) {
    return value !== undefined && value !== null && String(value).trim() !== '';
}

function normalizeUser(value) {
    return String(value || '').trim().toLowerCase();
}

function toEnvUserKey(value) {
    return normalizeUser(value)
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toUpperCase();
}

function getUserScopedEnv(prefix, usuario, key) {
    const userKey = toEnvUserKey(usuario);
    if (!userKey) {
        return '';
    }

    return process.env[prefix + '_USER_' + userKey + '_' + key] || '';
}

function getUserScopedValue(prefix, usuario, key, fallback = '') {
    if (key === 'LOGIN_USUARIO' || key === 'USERNAME') {
        return getUserExternalUsername(usuario) || getUserScopedEnv(prefix, usuario, key) || fallback || '';
    }

    return getUserScopedEnv(prefix, usuario, key) || fallback || '';
}

function getTokenEnvCandidates(prefix, usuario) {
    const userKey = toEnvUserKey(usuario);
    if (!userKey) {
        return [];
    }

    const candidates = [];
    if (prefix === 'TASKS_API') {
        candidates.push('USER_' + userKey + '_API_KEY_TASKS');
    }
    if (prefix === 'REPAIR_API') {
        candidates.push('USER_' + userKey + '_API_KEY_CERT');
    }

    candidates.push(prefix + '_USER_' + userKey + '_TOKEN');

    if (prefix === 'TASKS_API') {
        candidates.push('API_KEY_TAREAS_' + userKey, 'API_KEY_TASKS_' + userKey);
    }
    if (prefix === 'REPAIR_API') {
        candidates.push('API_KEY_CERT_' + userKey, 'CERT_API_USER_' + userKey + '_TOKEN');
    }

    return candidates;
}

function getUserScopedTokenEnvName(prefix, usuario) {
    return getTokenEnvCandidates(prefix, usuario)[0] || '';
}

function shouldRequireUserScopedToken(prefix, usuario) {
    if (!normalizeUser(usuario)) {
        return false;
    }

    const prefixFlag = process.env[prefix + '_REQUIRE_USER_TOKEN'];
    if (hasEnvValue(prefixFlag)) {
        return isTruthy(prefixFlag);
    }

    const globalRequireFlag = process.env.USER_API_REQUIRE_USER_TOKEN;
    if (hasEnvValue(globalRequireFlag)) {
        return isTruthy(globalRequireFlag);
    }

    if (isTruthy(process.env[prefix + '_ALLOW_GLOBAL_FALLBACK']) || isTruthy(process.env.USER_API_ALLOW_GLOBAL_FALLBACK)) {
        return false;
    }

    return getAllowedUsers().length > 0;
}

function getUserScopedToken(prefix, usuario, fallback = '') {
    for (const envName of getTokenEnvCandidates(prefix, usuario)) {
        if (process.env[envName]) {
            return process.env[envName];
        }
    }

    return shouldRequireUserScopedToken(prefix, usuario) ? '' : (fallback || '');
}

function getSessionUser(req) {
    if (req && req.sessionUser) {
        return normalizeUser(req.sessionUser);
    }

    if (req && req.user && req.user.usuario) {
        return normalizeUser(req.user.usuario);
    }

    const body = req.body || {};
    const query = req.query || {};
    const headers = req.headers || {};

    return String(
        headers['x-session-user']
        || headers['x-skynet-user']
        || body.sessionUser
        || body.usuarioSesion
        || query.sessionUser
        || query.usuarioSesion
        || ''
    ).trim();
}

function getConfiguredUsersFromProfiles() {
    const users = Object.keys(process.env)
        .map((key) => {
            const match = key.match(/^USER_([A-Z0-9_]+)_USERNAME$/);
            return match ? normalizeUser(process.env[key]) : '';
        })
        .filter(Boolean);

    return Array.from(new Set(users));
}

function getAllowedUsers() {
    const configured = process.env.TASKS_ALLOWED_USERS || process.env.TASKS_ALLOWED_USER || '';
    return Array.from(new Set([
        ...splitCsv(configured).map(normalizeUser),
        ...getConfiguredUsersFromProfiles()
    ].filter(Boolean)));
}

function getUserExternalUsername(usuario) {
    const userKey = toEnvUserKey(usuario);
    if (!userKey) {
        return '';
    }

    return normalizeUser(process.env['USER_' + userKey + '_USERNAME'] || usuario);
}

module.exports = {
    getAllowedUsers,
    getConfiguredUsersFromProfiles,
    getSessionUser,
    getTokenEnvCandidates,
    getUserExternalUsername,
    getUserScopedEnv,
    getUserScopedToken,
    getUserScopedTokenEnvName,
    getUserScopedValue,
    hasEnvValue,
    isTruthy,
    normalizeUser,
    shouldRequireUserScopedToken,
    splitCsv,
    toEnvUserKey
};
