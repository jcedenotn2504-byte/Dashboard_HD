const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { setEnvValues } = require('./envFile.service');
const {
    getAllowedUsers,
    hasEnvValue,
    isTruthy,
    normalizeUser,
    toEnvUserKey
} = require('./userApiProfiles.service');

const DEFAULT_SESSION_TTL = '12h';
const DEFAULT_COOKIE_NAME = 'skynetSession';
const PASSWORD_MAX_AGE_DAYS = 90;
const PASSWORD_WARNING_DAYS = 10;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function createAuthError(message, statusCode = 401) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function getJwtSecret() {
    if (!process.env.JWT_SECRET) {
        throw createAuthError('JWT_SECRET no esta configurado.', 503);
    }
    return process.env.JWT_SECRET;
}

function assertValidLoginUser(usuario) {
    const normalized = normalizeUser(usuario);
    if (!normalized || !/^[a-z0-9._-]+$/.test(normalized)) {
        throw createAuthError('Usuario invalido.', 400);
    }

    const allowedUsers = getAllowedUsers();
    if (allowedUsers.length > 0 && !allowedUsers.includes(normalized)) {
        throw createAuthError('Usuario no autorizado para este dashboard.', 403);
    }

    return normalized;
}

function getPasswordConfig(usuario) {
    const userKey = toEnvUserKey(usuario);
    return {
        userKey,
        userHash: process.env['USER_' + userKey + '_PASSWORD_HASH'] || '',
        userPassword: process.env['USER_' + userKey + '_PASSWORD'] || '',
        hash: process.env['DASHBOARD_USER_' + userKey + '_PASSWORD_HASH'] || '',
        password: process.env['DASHBOARD_USER_' + userKey + '_PASSWORD'] || ''
    };
}

function hasAnyPasswordConfigured() {
    return Object.keys(process.env).some((key) => (
        (/^DASHBOARD_USER_.+_PASSWORD(_HASH)?$/.test(key) || /^USER_.+_PASSWORD(_HASH)?$/.test(key))
        && hasEnvValue(process.env[key])
    ));
}

function isPasswordlessLoginAllowed() {
    if (hasEnvValue(process.env.DASHBOARD_ALLOW_PASSWORDLESS_LOGIN)) {
        return isTruthy(process.env.DASHBOARD_ALLOW_PASSWORDLESS_LOGIN);
    }

    return !hasAnyPasswordConfigured();
}

function isPlaceholderSecret(value) {
    return /^(PEGAR_|CAMBIAR_|PENDIENTE_|TOKEN_|XXXX)/i.test(String(value || '').trim());
}

function isBcryptHash(value) {
    return /^\$2[aby]\$\d{2}\$/.test(String(value || ''));
}

async function passwordMatches(candidate, configured) {
    if (!hasEnvValue(configured) || isPlaceholderSecret(configured)) {
        return false;
    }

    if (isBcryptHash(configured)) {
        return Boolean(candidate) && bcrypt.compare(String(candidate), configured);
    }

    return String(candidate || '') === String(configured);
}

async function assertPassword(usuario, password) {
    const config = getPasswordConfig(usuario);
    const candidates = [
        config.userHash,
        config.userPassword,
        config.hash,
        config.password
    ];

    for (const candidate of candidates) {
        if (await passwordMatches(password, candidate)) {
            return;
        }
    }

    if (!isPasswordlessLoginAllowed()) {
        throw createAuthError('Clave requerida para este usuario.', 401);
    }
}

function parsePasswordDate(value) {
    const text = String(value || '').trim();
    if (!text) {
        return null;
    }

    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(text) ? text + 'T00:00:00Z' : text;
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateOnly(date = new Date()) {
    return date.toISOString().slice(0, 10);
}

function getPasswordCreatedAt(usuario) {
    const userKey = toEnvUserKey(usuario);
    if (!userKey) {
        return '';
    }

    return process.env['USER_' + userKey + '_PASSWORD_CREATED_AT']
        || process.env['DASHBOARD_USER_' + userKey + '_PASSWORD_CREATED_AT']
        || '';
}

function getPasswordStatus(usuario, now = new Date()) {
    const createdAt = getPasswordCreatedAt(usuario);
    const createdDate = parsePasswordDate(createdAt);

    if (!createdDate) {
        return {
            createdAt: createdAt || '',
            expiresAt: '',
            maxAgeDays: PASSWORD_MAX_AGE_DAYS,
            warningDays: PASSWORD_WARNING_DAYS,
            daysUntilExpiration: 0,
            expired: true,
            warning: false,
            missingCreatedAt: true
        };
    }

    const elapsedDays = Math.max(0, Math.floor((now.getTime() - createdDate.getTime()) / MS_PER_DAY));
    const expiresAtDate = new Date(createdDate.getTime() + PASSWORD_MAX_AGE_DAYS * MS_PER_DAY);
    const daysUntilExpiration = Math.ceil((expiresAtDate.getTime() - now.getTime()) / MS_PER_DAY);
    const expired = daysUntilExpiration <= 0;

    return {
        createdAt: formatDateOnly(createdDate),
        expiresAt: formatDateOnly(expiresAtDate),
        maxAgeDays: PASSWORD_MAX_AGE_DAYS,
        warningDays: PASSWORD_WARNING_DAYS,
        ageDays: elapsedDays,
        daysUntilExpiration: Math.max(0, daysUntilExpiration),
        expired,
        warning: !expired && daysUntilExpiration <= PASSWORD_WARNING_DAYS,
        missingCreatedAt: false
    };
}

async function loginDashboardUser({ usuario, password }) {
    const normalized = assertValidLoginUser(usuario);
    await assertPassword(normalized, password);
    return {
        usuario: normalized,
        passwordStatus: getPasswordStatus(normalized)
    };
}

function validateNewPassword(currentPassword, newPassword) {
    const next = String(newPassword || '');
    if (next.length < 8) {
        throw createAuthError('La nueva clave debe tener al menos 8 caracteres.', 400);
    }

    if (String(currentPassword || '') === next) {
        throw createAuthError('La nueva clave debe ser diferente a la actual.', 400);
    }
}

async function changeDashboardPassword({ usuario, currentPassword, newPassword }) {
    const normalized = assertValidLoginUser(usuario);
    await assertPassword(normalized, currentPassword);
    validateNewPassword(currentPassword, newPassword);

    const userKey = toEnvUserKey(normalized);
    const passwordHash = await bcrypt.hash(String(newPassword), 12);
    const createdAt = formatDateOnly();

    setEnvValues({
        ['USER_' + userKey + '_PASSWORD_HASH']: passwordHash,
        ['USER_' + userKey + '_PASSWORD']: '',
        ['USER_' + userKey + '_PASSWORD_CREATED_AT']: createdAt
    });

    return {
        usuario: normalized,
        passwordStatus: getPasswordStatus(normalized)
    };
}

function signSession(user) {
    const usuario = assertValidLoginUser(user && user.usuario);
    const ttl = process.env.DASHBOARD_SESSION_TTL || DEFAULT_SESSION_TTL;
    const token = jwt.sign(
        {
            sub: usuario,
            usuario
        },
        getJwtSecret(),
        { expiresIn: ttl }
    );

    return {
        token,
        usuario,
        expiresIn: ttl
    };
}

function getSessionCookieName() {
    return process.env.DASHBOARD_SESSION_COOKIE_NAME || DEFAULT_COOKIE_NAME;
}

function extractCookieToken(req) {
    const cookieHeader = String(req && req.headers && req.headers.cookie || '');
    if (!cookieHeader) {
        return '';
    }

    const cookieName = getSessionCookieName();
    const cookies = cookieHeader.split(';').map((item) => item.trim());
    const cookie = cookies.find((item) => item.startsWith(cookieName + '='));
    if (!cookie) {
        return '';
    }

    return decodeURIComponent(cookie.slice(cookieName.length + 1));
}

function extractBearerToken(req) {
    const header = req && (req.headers.authorization || req.headers.Authorization);
    const value = String(header || '').trim();
    if (value) {
        const match = value.match(/^Bearer\s+(.+)$/i);
        return match ? match[1].trim() : value;
    }

    return extractCookieToken(req);
}

function verifySessionToken(token) {
    if (!token) {
        throw createAuthError('Sesion requerida.', 401);
    }

    try {
        const decoded = jwt.verify(token, getJwtSecret());
        const usuario = assertValidLoginUser(decoded.usuario || decoded.sub);
        return {
            ...decoded,
            usuario
        };
    } catch (error) {
        if (error.statusCode) {
            throw error;
        }
        throw createAuthError('Sesion invalida o expirada.', 401);
    }
}

function authenticateRequest(req) {
    return verifySessionToken(extractBearerToken(req));
}

module.exports = {
    authenticateRequest,
    changeDashboardPassword,
    extractBearerToken,
    getSessionCookieName,
    getPasswordStatus,
    isBcryptHash,
    loginDashboardUser,
    signSession,
    verifySessionToken
};
