const fs = require('fs/promises');
const path = require('path');

const DEFAULT_FORUM_FILE = 'data/foro_conversaciones.txt';
const MAX_TITLE_LENGTH = 100;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_LIMIT = 200;

function getForumFilePath() {
    const configuredPath = process.env.FORO_CONVERSACIONES_FILE || DEFAULT_FORUM_FILE;
    return path.isAbsolute(configuredPath)
        ? configuredPath
        : path.join(__dirname, '..', configuredPath);
}

function getRelativeForumPath(filePath) {
    return path.relative(path.join(__dirname, '..'), filePath).replace(/\\/g, '/');
}

function normalizeSingleLine(value, maxLength) {
    return String(value || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLength);
}

function normalizeMessage(value) {
    return String(value || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .trim()
        .slice(0, MAX_MESSAGE_LENGTH);
}

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

async function ensureForumFile(filePath = getForumFilePath()) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    try {
        await fs.access(filePath);
    } catch {
        await fs.writeFile(filePath, '', 'utf8');
    }
}

function parseMessageLine(line) {
    try {
        const parsed = JSON.parse(line);
        if (!parsed || typeof parsed !== 'object') {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function buildThreads(entries, limit) {
    const byId = new Map();
    const roots = [];

    entries.forEach((entry) => {
        const normalized = {
            ...entry,
            respuestas: []
        };
        byId.set(normalized.id, normalized);
    });

    byId.forEach((entry) => {
        if (entry.parentId && byId.has(entry.parentId)) {
            byId.get(entry.parentId).respuestas.push(entry);
        } else {
            roots.push(entry);
        }
    });

    roots.forEach((entry) => {
        entry.respuestas.sort((left, right) => String(left.fecha || '').localeCompare(String(right.fecha || '')));
    });

    return roots
        .sort((left, right) => String(right.fecha || '').localeCompare(String(left.fecha || '')))
        .slice(0, limit);
}

async function listarMensajes(options = {}) {
    const filePath = getForumFilePath();
    const requestedLimit = Number(options.limit || 100);
    const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 100, 1), MAX_LIMIT);

    await ensureForumFile(filePath);
    const content = await fs.readFile(filePath, 'utf8').catch(() => '');
    const entries = content
        .split(/\r?\n/)
        .filter(Boolean)
        .map(parseMessageLine)
        .filter(Boolean);
    const mensajes = buildThreads(entries, limit);

    return {
        archivo: getRelativeForumPath(filePath),
        total: mensajes.length,
        totalEntradas: entries.length,
        mensajes
    };
}

async function crearMensaje(payload = {}) {
    const usuario = normalizeSingleLine(payload.usuario, 60).toLowerCase();
    const titulo = normalizeSingleLine(payload.titulo, MAX_TITLE_LENGTH) || 'Conversacion operativa';
    const mensaje = normalizeMessage(payload.mensaje);
    const parentId = normalizeSingleLine(payload.parentId, 80);

    if (!usuario) {
        throw createError('No se encontro el usuario de la sesion.', 401);
    }

    if (!mensaje) {
        throw createError('El mensaje del foro es obligatorio.', 400);
    }

    const filePath = getForumFilePath();
    const entry = {
        id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        usuario,
        titulo,
        mensaje,
        parentId: parentId || undefined,
        fecha: new Date().toISOString()
    };

    await ensureForumFile(filePath);
    await fs.appendFile(filePath, JSON.stringify(entry) + '\n', 'utf8');

    return entry;
}

module.exports = {
    DEFAULT_FORUM_FILE,
    getForumFilePath,
    listarMensajes,
    crearMensaje
};
