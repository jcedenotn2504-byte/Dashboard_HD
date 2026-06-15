require('dotenv').config();
const { parseObservacionEquipo } = require('./observacionParser.service');

function getConfig() {
    return {
        baseUrl: process.env.TELCOS_API_BASE_URL,
        token: process.env.TELCOS_API_TOKEN,
        equipmentPath: process.env.TELCOS_API_EQUIPMENT_PATH
    };
}

function replaceParams(path, params) {
    return Object.keys(params).reduce((currentPath, key) => {
        return currentPath.replaceAll('{' + key + '}', encodeURIComponent(params[key] || ''));
    }, path);
}

async function callTelcos(params) {
    const config = getConfig();

    if (!config.baseUrl || !config.equipmentPath) {
        return null;
    }

    if (typeof fetch !== 'function') {
        throw new Error('La version de Node no tiene fetch global. Usa Node 18+ o agrega un cliente HTTP.');
    }

    const headers = { 'Content-Type': 'application/json' };
    if (config.token) {
        headers.Authorization = 'Bearer ' + config.token;
    }

    const response = await fetch(config.baseUrl.replace(/\/$/, '') + replaceParams(config.equipmentPath, params), {
        method: 'GET',
        headers
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error('API Telcos respondio ' + response.status + ': ' + JSON.stringify(data));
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

function normalizeEquipment(payload, fallbackTask) {
    const source = payload && (payload.payload || payload.data || payload.equipo || payload);
    const parsed = parseObservacionEquipo(fallbackTask.detalle);

    return {
        usuarioFinal: getFirstDefined(source, ['usuarioFinal', 'usuario', 'responsable']) || fallbackTask.usuarioFinal || parsed.usuarioFinal,
        nombreEquipo: getFirstDefined(source, ['nombreEquipo', 'equipo', 'nombre', 'descripcionEquipo']) || fallbackTask.nombreEquipo || parsed.nombreEquipo,
        marca: getFirstDefined(source, ['marca', 'brand']) || fallbackTask.marca || parsed.marca,
        modelo: getFirstDefined(source, ['modelo', 'model']) || fallbackTask.modelo || parsed.modelo,
        serie: getFirstDefined(source, ['serie', 'serial']) || fallbackTask.serie || parsed.serie,
        imei: getFirstDefined(source, ['imei', 'IMEI']) || fallbackTask.imei || parsed.imei,
        area: getFirstDefined(source, ['area', 'unidad']),
        departamento: getFirstDefined(source, ['departamento', 'dependencia']) || fallbackTask.departamento || parsed.departamento,
        ciudad: getFirstDefined(source, ['ciudad', 'localidad']),
        raw: source || null
    };
}

async function obtenerEquipoParaTarea(tarea) {
    const payload = await callTelcos({
        tareaId: tarea.id,
        serie: tarea.serie,
        numero: tarea.numero
    });

    return normalizeEquipment(payload, tarea);
}

module.exports = {
    obtenerEquipoParaTarea
};
