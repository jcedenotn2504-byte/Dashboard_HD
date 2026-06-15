require('dotenv').config();

const logger = require('./logger.service');

const DEFAULT_BASE_URL = 'https://apis.i.telconet.net';
const DEFAULT_SERIES_PATH = '/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}';
const DEFAULT_ASSIGNED_EQUIPMENT_PATH = '/coreUtility/api/operation/dynamic/consultarEquiposAsignadosEmpleadoTN';

function getConfig() {
    return {
        baseUrl: process.env.TELCOS_SERIES_API_BASE_URL || process.env.TELCOS_API_BASE_URL || DEFAULT_BASE_URL,
        token: process.env.TELCOS_SERIES_API_TOKEN || process.env.TELCOS_API_TOKEN || process.env.TASKS_API_TOKEN || '',
        path: process.env.TELCOS_SERIES_API_PATH || DEFAULT_SERIES_PATH,
        altPath: process.env.TELCOS_SERIES_API_ALT_PATH || '',
        assignedEquipmentPath: process.env.TELCOS_ASSIGNED_EQUIPMENT_PATH || DEFAULT_ASSIGNED_EQUIPMENT_PATH,
        page: process.env.TELCOS_SERIES_API_PAGE || '1',
        size: process.env.TELCOS_SERIES_API_SIZE || '200'
    };
}

function normalizeSerie(value) {
    const serie = String(value || '').trim();
    if (!serie) {
        const error = new Error('El campo serie es obligatorio.');
        error.statusCode = 400;
        throw error;
    }
    if (serie.includes('..') || /[\\/]/.test(serie)) {
        const error = new Error('Serie invalida.');
        error.statusCode = 400;
        throw error;
    }
    if (serie.length > 120) {
        const error = new Error('Serie demasiado larga.');
        error.statusCode = 400;
        throw error;
    }
    return serie;
}

function replaceParams(path, params) {
    return Object.keys(params).reduce((currentPath, key) => {
        const value = params[key] === undefined || params[key] === null ? '' : params[key];
        return currentPath.replaceAll('{' + key + '}', encodeURIComponent(value));
    }, path);
}

function buildSeriesUrl(config, serie, path) {
    const base = String(config.baseUrl || '').replace(/\/$/, '');
    const resolvedPath = replaceParams(path || config.path || DEFAULT_SERIES_PATH, {
        serie,
        page: config.page,
        size: config.size
    });
    return base + (resolvedPath.startsWith('/') ? resolvedPath : '/' + resolvedPath);
}

function appendQueryParam(url, key, value) {
    const cleanValue = String(value || '').trim();
    if (!cleanValue || new RegExp('([?&])' + key + '=').test(url)) {
        return url;
    }
    return url + (url.includes('?') ? '&' : '?') + key + '=' + encodeURIComponent(cleanValue);
}

function buildAssignedEquipmentUrl(config, filters = {}) {
    const base = String(config.baseUrl || '').replace(/\/$/, '');
    const path = replaceParams(config.assignedEquipmentPath || DEFAULT_ASSIGNED_EQUIPMENT_PATH, {
        loginCustodio: filters.loginCustodio || '',
        nombreCustodio: filters.nombreCustodio || '',
        estado: filters.estado || '',
        tipoArticulo: filters.tipoArticulo || ''
    });
    let url = base + (path.startsWith('/') ? path : '/' + path);
    url = appendQueryParam(url, 'LOGIN_CUSTODIO', filters.loginCustodio);
    url = appendQueryParam(url, 'NOMBRE_CUSTODIO', filters.nombreCustodio);
    url = appendQueryParam(url, 'ESTADO', filters.estado);
    url = appendQueryParam(url, 'TIPO_ARTICULO', filters.tipoArticulo);
    return url;
}

const EQUIPMENT_KEYS = [
    'SERIE',
    'serie',
    'NUMERO_SERIE',
    'serial',
    'RESPONSABLE',
    'responsable',
    'CLIENTE',
    'cliente',
    'ESTADO_NAF',
    'estadoNaf',
    'ESTADO_TELCOS',
    'estadoTelcos',
    'NOMBRE_CUSTODIO',
    'LOGIN_CUSTODIO',
    'ARTICULO_ID',
    'NO_ARTICULO',
    'ESTADO',
    'TIPO_ARTICULO',
    'DESCRIPCION_ARTICULO'
];

function isPlainObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value);
}

function flattenObject(source, target = {}) {
    if (!isPlainObject(source)) {
        return target;
    }

    Object.entries(source).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') {
            return;
        }
        if (isPlainObject(value)) {
            flattenObject(value, target);
            return;
        }
        target[key] = value;
    });

    return target;
}

function hasEquipmentShape(value) {
    if (!isPlainObject(value)) {
        return false;
    }
    const flat = flattenObject(value);
    const lowerKeys = new Set(Object.keys(flat).map((key) => key.toLowerCase()));
    return EQUIPMENT_KEYS.some((key) => lowerKeys.has(key.toLowerCase()));
}

function findRowsDeep(value, depth = 0) {
    if (depth > 5 || value === null || value === undefined) {
        return [];
    }
    if (Array.isArray(value)) {
        return value;
    }
    if (!isPlainObject(value)) {
        return [];
    }

    const preferredKeys = ['data', 'datos', 'payload', 'items', 'results', 'rows', 'registros', 'elementos'];
    for (const key of preferredKeys) {
        if (value[key] !== undefined) {
            const rows = findRowsDeep(value[key], depth + 1);
            if (rows.length || Array.isArray(value[key])) {
                return rows;
            }
        }
    }

    for (const item of Object.values(value)) {
        const rows = findRowsDeep(item, depth + 1);
        if (rows.length) {
            return rows;
        }
    }

    return [];
}

function extractRows(payload) {
    const candidates = [
        payload && payload.data,
        payload && payload.payload && payload.payload.data,
        payload && payload.payload,
        payload && payload.items,
        payload && payload.results,
        payload
    ];
    const directRows = candidates.find(Array.isArray);
    if (directRows) {
        return directRows;
    }

    const deepRows = findRowsDeep(payload);
    if (deepRows.length) {
        return deepRows;
    }

    const objectRow = candidates.find(hasEquipmentShape);
    return objectRow ? [objectRow] : [];
}

function firstDefined(source, keys) {
    const flat = flattenObject(source);
    const caseInsensitive = Object.entries(flat).reduce((acc, [key, value]) => {
        acc[key.toLowerCase()] = value;
        return acc;
    }, {});

    for (const key of keys) {
        if (flat && flat[key] !== undefined && flat[key] !== null && flat[key] !== '') {
            return flat[key];
        }
        const lowerValue = caseInsensitive[key.toLowerCase()];
        if (lowerValue !== undefined && lowerValue !== null && lowerValue !== '') {
            return lowerValue;
        }
    }
    return '';
}

function normalizeEquipment(row) {
    const serie = String(firstDefined(row, ['SERIE', 'serie', 'NUMERO_SERIE', 'serial', 'SERIAL', 'serieFisica', 'CODIGO_SERIE', 'ARTICULO_ID']) || '');
    const responsable = String(firstDefined(row, ['RESPONSABLE', 'responsable', 'NOMBRE_CUSTODIO', 'custodio', 'USUARIO', 'usuarioAsignado', 'USUARIO_ASIGNADO']) || '');
    const cliente = String(firstDefined(row, ['CLIENTE', 'cliente', 'LOGIN_CUSTODIO', 'loginCustodio', 'LOGIN_CLIENTE', 'LOGIN']) || '');
    const estadoNaf = String(firstDefined(row, ['ESTADO_NAF', 'estadoNaf', 'ESTADO_NAF_EQUIPO', 'NAF_ESTADO', 'ESTADO_ARTICULO', 'ESTADO']) || '');
    const estadoTelcos = String(firstDefined(row, ['ESTADO_TELCOS', 'estadoTelcos', 'ESTADO_TELCO', 'ESTADO_SERVICIO']) || '');
    const estado = String(firstDefined(row, ['ESTADO', 'estado', 'ESTADO_NAF', 'estadoNaf', 'ESTADO_NAF_EQUIPO', 'ESTADO_ARTICULO', 'ESTADO_TELCOS', 'estadoTelcos', 'ESTADO_SERVICIO']) || '');
    const nombreCustodio = String(firstDefined(row, ['NOMBRE_CUSTODIO', 'nombreCustodio']) || '');
    const loginCustodio = String(firstDefined(row, ['LOGIN_CUSTODIO', 'loginCustodio']) || '');
    const noArticulo = String(firstDefined(row, ['NO_ARTICULO', 'noArticulo', 'ARTICULO_ID', 'ID_ARTICULO', 'CODIGO_ARTICULO']) || '');
    const articuloId = String(firstDefined(row, ['ARTICULO_ID', 'articuloId']) || '');

    return {
        serie,
        responsable,
        cliente,
        custodio_asignado: nombreCustodio || responsable || loginCustodio || cliente,
        descripcion: String(firstDefined(row, ['DESCRIPCION', 'DESCRIPCION_ARTICULO', 'descripcion', 'NOMBRE_ARTICULO', 'ARTICULO']) || ''),
        estado,
        estado_naf: estadoNaf,
        estado_telcos: estadoTelcos,
        ubicacion: String(firstDefined(row, ['UBICACION', 'ubicacion', 'BODEGA', 'CIUDAD', 'ciudad']) || ''),
        tipo_articulo: String(firstDefined(row, ['TIPO_ARTICULO', 'tipoArticulo', 'TIPO', 'FAMILIA']) || ''),
        no_articulo: noArticulo,
        articulo_id: articuloId,
        identificador_articulo: articuloId || noArticulo || serie,
        nombre_custodio: nombreCustodio,
        login_custodio: loginCustodio,
        empresa_custodio_id: String(firstDefined(row, ['EMPRESA_CUSTODIO_ID', 'empresaCustodioId']) || ''),
        fecha_asignacion: String(firstDefined(row, ['FECHA_ASIGNACION', 'fechaAsignacion']) || ''),
        fecha_inicio: String(firstDefined(row, ['FECHA_INICIO', 'fechaInicio']) || ''),
        fecha_fin: String(firstDefined(row, ['FECHA_FIN', 'fechaFin']) || ''),
        tipo_transaccion_id: String(firstDefined(row, ['TIPO_TRANSACCION_ID', 'tipoTransaccionId']) || ''),
        ind_requiere_serie: String(firstDefined(row, ['IND_REQUIERE_SERIE', 'indRequiereSerie']) || ''),
        cantidad: String(firstDefined(row, ['CANTIDAD', 'cantidad']) || ''),
        marca: String(firstDefined(row, ['MARCA', 'marca']) || ''),
        modelo: String(firstDefined(row, ['MODELO', 'modelo']) || ''),
        raw: row
    };
}

function summarizePayload(payload) {
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return String(text || '').slice(0, 300);
}

function createAttempt({ name, url, response, payload, rows }) {
    const attempt = {
        name,
        url,
        status: response ? response.status : null,
        ok: response ? response.ok : false,
        rows: Array.isArray(rows) ? rows.length : 0
    };
    if (!attempt.ok || attempt.rows === 0) {
        attempt.payload = summarizePayload(payload);
    }
    return attempt;
}

function createNotFoundError(serie, attempts) {
    const error = new Error('No se encontro informacion para esta serie en NAF/Telcos.');
    error.statusCode = 404;
    error.code = 'SERIE_NOT_FOUND';
    error.serie = serie;
    error.attempts = attempts;
    const assignedAttempt = attempts.find((attempt) => attempt.name === 'historial-custodio');
    error.recommendation = assignedAttempt
        ? 'El historial del custodio fue consultado, pero ningun registro coincide con SERIE, ARTICULO_ID o NO_ARTICULO. Revisa el custodio, estado o tipo de articulo.'
        : 'Verifica que el valor ingresado sea la SERIE fisica del equipo. Si corresponde a NO_ARTICULO, ARTICULO_ID o material NAF, ingresa tambien el login o nombre del custodio para buscar en su historial.';
    return error;
}

function isRecoverableEmptyStatus(status) {
    return [400, 404].includes(Number(status));
}

function normalizeAssignedFilters(options = {}) {
    return {
        loginCustodio: String(options.loginCustodio || options.LOGIN_CUSTODIO || '').trim(),
        nombreCustodio: String(options.nombreCustodio || options.NOMBRE_CUSTODIO || '').trim(),
        estado: String(options.estado || options.ESTADO || '').trim(),
        tipoArticulo: String(options.tipoArticulo || options.TIPO_ARTICULO || '').trim()
    };
}

function hasAssignedIdentifier(filters) {
    return Boolean(filters.loginCustodio || filters.nombreCustodio);
}

function getComparableValues(row) {
    const keys = [
        'SERIE',
        'serie',
        'ARTICULO_ID',
        'articuloId',
        'NO_ARTICULO',
        'noArticulo',
        'CODIGO_ARTICULO',
        'ID_ARTICULO'
    ];
    return keys
        .map((key) => firstDefined(row, [key]))
        .filter((value) => value !== undefined && value !== null && value !== '')
        .map((value) => String(value).trim().toUpperCase());
}

function filterAssignedRows(rows, serie) {
    const target = String(serie || '').trim().toUpperCase();
    return rows.filter((row) => getComparableValues(row).includes(target));
}

async function fetchJson(url, token, extraHeaders = {}) {
    const response = await fetch(url, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token,
            ...extraHeaders
        }
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
        ? await response.json()
        : await response.text();
    return { response, payload };
}

async function consultarHistorialCustodio(config, serie, filters, attempts) {
    if (!hasAssignedIdentifier(filters)) {
        return null;
    }

    const url = buildAssignedEquipmentUrl(config, filters);
    const { response, payload } = await fetchJson(url, config.token, {
        page: config.page,
        size: config.size
    });
    const rows = response.ok ? extractRows(payload) : [];
    const matchedRows = response.ok ? filterAssignedRows(rows, serie) : [];

    attempts.push({
        ...createAttempt({
            name: 'historial-custodio',
            url,
            response,
            payload,
            rows
        }),
        matchedRows: matchedRows.length
    });

    if (!response.ok || matchedRows.length === 0) {
        return null;
    }

    const normalized = matchedRows.map(normalizeEquipment);
    await logger.logInfo('Articulo encontrado en historial NAF por custodio', {
        serie,
        total: normalized.length,
        loginCustodio: filters.loginCustodio || null,
        nombreCustodio: filters.nombreCustodio || null,
        url
    }).catch(() => {});

    return {
        ok: true,
        serie,
        total: normalized.length,
        source: 'historial-custodio',
        equipo: normalized[0],
        data: normalized
    };
}

async function consultarSerieTelcos(value, options = {}) {
    const serie = normalizeSerie(value);
    const config = getConfig();
    const attempts = [];
    const assignedFilters = normalizeAssignedFilters(options);

    if (!config.baseUrl || !config.path || !config.token) {
        const error = new Error('Falta configurar TELCOS_API_TOKEN o TELCOS_SERIES_API_TOKEN para validar series.');
        error.statusCode = 503;
        throw error;
    }
    if (typeof fetch !== 'function') {
        throw new Error('La version de Node no tiene fetch global. Usa Node 18+.');
    }

    const primaryUrl = buildSeriesUrl(config, serie, config.path);
    const response = await fetch(primaryUrl, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + config.token
        }
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

    const rows = response.ok ? extractRows(payload) : [];
    attempts.push(createAttempt({
        name: 'principal',
        url: primaryUrl,
        response,
        payload,
        rows
    }));

    if (response.ok && rows.length) {
        const normalized = rows.map(normalizeEquipment);
        await logger.logInfo('Serie encontrada en Telcos', {
            serie,
            total: normalized.length,
            responsable: normalized[0].custodio_asignado || normalized[0].responsable || null,
            estado: normalized[0].estado || normalized[0].estado_naf || normalized[0].estado_telcos || null,
            url: primaryUrl
        }).catch(() => {});

        return {
            ok: true,
            serie,
            total: normalized.length,
            source: 'serie-principal',
            equipo: normalized[0],
            data: normalized
        };
    }

    const primaryError = {
        url: primaryUrl,
        status: response.status,
        payload: typeof payload === 'string' ? payload : JSON.stringify(payload)
    };

    if (config.altPath) {
        const fallbackUrl = buildSeriesUrl(config, serie, config.altPath);
        const fallbackResponse = await fetch(fallbackUrl, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + config.token
            }
        });
        const fallbackContentType = fallbackResponse.headers.get('content-type') || '';
        const fallbackPayload = fallbackContentType.includes('application/json')
            ? await fallbackResponse.json()
            : await fallbackResponse.text();
        const fallbackRows = fallbackResponse.ok ? extractRows(fallbackPayload) : [];
        attempts.push(createAttempt({
            name: 'fallback',
            url: fallbackUrl,
            response: fallbackResponse,
            payload: fallbackPayload,
            rows: fallbackRows
        }));

        if (fallbackResponse.ok && fallbackRows.length) {
            const normalized = fallbackRows.map(normalizeEquipment);
            await logger.logInfo('Serie encontrada en Telcos (fallback)', {
                serie,
                total: normalized.length,
                responsable: normalized[0].custodio_asignado || normalized[0].responsable || null,
                estado: normalized[0].estado || normalized[0].estado_naf || normalized[0].estado_telcos || null,
                url: fallbackUrl
            }).catch(() => {});

            return {
                ok: true,
                serie,
                total: normalized.length,
                source: 'serie-fallback',
                equipo: normalized[0],
                data: normalized
            };
        }

        await logger.logError('Error al consultar serie Telcos', {
            serie,
            primary: primaryError,
            fallback: {
                url: fallbackUrl,
                status: fallbackResponse.status,
                payload: typeof fallbackPayload === 'string' ? fallbackPayload : JSON.stringify(fallbackPayload)
            }
        }).catch(() => {});

        const assignedResult = await consultarHistorialCustodio(config, serie, assignedFilters, attempts);
        if (assignedResult) {
            return assignedResult;
        }

        if (!response.ok && fallbackResponse.ok === false && !isRecoverableEmptyStatus(fallbackResponse.status)) {
            const error = new Error('API Telcos respondio ' + fallbackResponse.status + ' en fallback.');
            error.statusCode = fallbackResponse.status;
            throw error;
        }

        throw createNotFoundError(serie, attempts);
    }

    await logger.logError('Error al consultar serie Telcos', {
        serie,
        url: primaryUrl,
        status: response.status,
        payload: primaryError.payload
    }).catch(() => {});

    const assignedResult = await consultarHistorialCustodio(config, serie, assignedFilters, attempts);
    if (assignedResult) {
        return assignedResult;
    }

    if (!response.ok && !isRecoverableEmptyStatus(response.status)) {
        const error = new Error('API Telcos respondio ' + response.status + '.');
        error.statusCode = response.status;
        throw error;
    }

    throw createNotFoundError(serie, attempts);
}

module.exports = {
    buildAssignedEquipmentUrl,
    buildSeriesUrl,
    consultarSerieTelcos,
    extractRows,
    getConfig,
    normalizeEquipment,
    normalizeSerie
};
