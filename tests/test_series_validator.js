const assert = require('node:assert/strict');
const test = require('node:test');
const seriesValidator = require('../services/series_validator.service');

const originalEnv = { ...process.env };
const originalFetch = global.fetch;

test.afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
});

test('validador rechaza serie vacia y path traversal', () => {
    assert.throws(() => seriesValidator.normalizeSerie(''), /serie es obligatorio/);
    assert.throws(() => seriesValidator.normalizeSerie('../secret'), /Serie invalida/);
    assert.throws(() => seriesValidator.normalizeSerie('folder\\serie'), /Serie invalida/);
});

test('validador consulta consultaElementosClienteTN por serie y normaliza respuesta', async () => {
    process.env.TELCOS_SERIES_API_TOKEN = 'token-prueba';
    process.env.TELCOS_SERIES_API_BASE_URL = 'https://apis.i.telconet.net';
    process.env.TELCOS_SERIES_API_PATH = '/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}';

    global.fetch = async (url, options) => {
        assert.equal(url, 'https://apis.i.telconet.net/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE=ABC123');
        assert.equal(options.method, 'GET');
        assert.equal(options.headers.Authorization, 'Bearer token-prueba');
        return new Response(JSON.stringify({
            data: [{
                SERIE: 'ABC123',
                RESPONSABLE: 'ONA URQUIZO JORGE PATRICIO',
                CLIENTE: 'ercobanos',
                ESTADO_NAF: 'Asignado',
                ESTADO_TELCOS: 'Activo',
                UBICACION: 'Guayaquil',
                DESCRIPCION: 'ONT'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await seriesValidator.consultarSerieTelcos('ABC123');
    assert.equal(result.ok, true);
    assert.equal(result.serie, 'ABC123');
    assert.equal(result.equipo.responsable, 'ONA URQUIZO JORGE PATRICIO');
    assert.equal(result.equipo.custodio_asignado, 'ONA URQUIZO JORGE PATRICIO');
    assert.equal(result.equipo.cliente, 'ercobanos');
    assert.equal(result.equipo.estado, 'Asignado');
    assert.equal(result.equipo.estado_naf, 'Asignado');
});

test('validador devuelve error claro si no hay registros', async () => {
    process.env.TELCOS_SERIES_API_TOKEN = 'token-prueba';
    global.fetch = async () => new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
    });

    await assert.rejects(
        async () => {
            try {
                await seriesValidator.consultarSerieTelcos('SINREGISTRO');
            } catch (error) {
                assert.equal(error.code, 'SERIE_NOT_FOUND');
                assert.equal(error.statusCode, 404);
                assert.ok(Array.isArray(error.attempts));
                assert.equal(error.attempts[0].rows, 0);
                throw error;
            }
        },
        /No se encontro informacion/
    );
});

test('buildSeriesUrl reemplaza page y size cuando path incluye placeholders', () => {
    process.env.TELCOS_SERIES_API_BASE_URL = 'https://apis.i.telconet.net';
    process.env.TELCOS_SERIES_API_PATH = '/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}&page={page}&size={size}';
    process.env.TELCOS_SERIES_API_PAGE = '2';
    process.env.TELCOS_SERIES_API_SIZE = '50';

    const config = seriesValidator.getConfig();
    const url = seriesValidator.buildSeriesUrl(config, 'ABC123');

    assert.equal(url, 'https://apis.i.telconet.net/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE=ABC123&page=2&size=50');
});

test('validador usa path alternativo cuando el principal no responde', async () => {
    process.env.TELCOS_SERIES_API_TOKEN = 'token-prueba';
    process.env.TELCOS_SERIES_API_BASE_URL = 'https://apis.i.telconet.net';
    process.env.TELCOS_SERIES_API_PATH = '/path/invalido?SERIE={serie}';
    process.env.TELCOS_SERIES_API_ALT_PATH = '/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}';

    global.fetch = async (url, options) => {
        if (url.includes('/path/invalido')) {
            return new Response(JSON.stringify({ error: 'Invalid path' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' }
            });
        }
        assert.equal(url, 'https://apis.i.telconet.net/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE=ALT123');
        return new Response(JSON.stringify({
            data: [{ SERIE: 'ALT123', RESPONSABLE: 'TEST', CLIENTE: 'test', ESTADO_NAF: 'OK', ESTADO_TELCOS: 'Activo', UBICACION: 'HQ', DESCRIPCION: 'ONT' }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await seriesValidator.consultarSerieTelcos('ALT123');
    assert.equal(result.ok, true);
    assert.equal(result.serie, 'ALT123');
    assert.equal(result.equipo.serie, 'ALT123');
});

test('extractRows soporta payload anidado y normalizeEquipment alias NAF', () => {
    const rows = seriesValidator.extractRows({
        payload: {
            respuesta: {
                registros: [{
                    SERIAL: 'NEST123',
                    USUARIO_ASIGNADO: 'jcedeno',
                    LOGIN_CLIENTE: 'cliente1',
                    ESTADO_NAF_EQUIPO: 'Disponible',
                    ESTADO_SERVICIO: 'Activo',
                    NOMBRE_ARTICULO: 'Laptop',
                    ID_ARTICULO: 'A-1'
                }]
            }
        }
    });

    assert.equal(rows.length, 1);
    const equipo = seriesValidator.normalizeEquipment(rows[0]);
    assert.equal(equipo.serie, 'NEST123');
    assert.equal(equipo.responsable, 'jcedeno');
    assert.equal(equipo.cliente, 'cliente1');
    assert.equal(equipo.estado_naf, 'Disponible');
    assert.equal(equipo.estado_telcos, 'Activo');
    assert.equal(equipo.no_articulo, 'A-1');
});

test('extractRows acepta respuesta directa con forma de equipo', () => {
    const rows = seriesValidator.extractRows({
        SERIE: 'DIRECT123',
        ESTADO_NAF: 'Asignado',
        CLIENTE: 'cliente2'
    });

    assert.equal(rows.length, 1);
    assert.equal(seriesValidator.normalizeEquipment(rows[0]).serie, 'DIRECT123');
});

test('validador busca en historial NAF por custodio y filtra por NO_ARTICULO', async () => {
    process.env.TELCOS_SERIES_API_TOKEN = 'token-prueba';
    process.env.TELCOS_SERIES_API_BASE_URL = 'https://apis.i.telconet.net';
    process.env.TELCOS_SERIES_API_PATH = '/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}';
    process.env.TELCOS_SERIES_API_ALT_PATH = '';
    process.env.TELCOS_ASSIGNED_EQUIPMENT_PATH = '/coreUtility/api/operation/dynamic/consultarEquiposAsignadosEmpleadoTN';

    global.fetch = async (url, options) => {
        assert.equal(options.headers.Authorization, 'Bearer token-prueba');
        if (url.includes('consultaElementosClienteTN')) {
            assert.equal(url, 'https://apis.i.telconet.net/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE=915278');
            return new Response(JSON.stringify({ page: 1, size: 100, data: [] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        assert.equal(url, 'https://apis.i.telconet.net/coreUtility/api/operation/dynamic/consultarEquiposAsignadosEmpleadoTN?LOGIN_CUSTODIO=ebarreno&ESTADO=Asignado');
        assert.equal(options.headers.page, '1');
        assert.equal(options.headers.size, '200');
        return new Response(JSON.stringify({
            page: 1,
            size: 200,
            data: [{
                NOMBRE_CUSTODIO: 'BARRENO MOREJON EDGAR ENRIQUE',
                LOGIN_CUSTODIO: 'ebarreno',
                ARTICULO_ID: 'TNC-FIB-001-2024',
                SERIE: null,
                NO_ARTICULO: '915278',
                TIPO_ARTICULO: 'Materiales',
                DESCRIPCION_ARTICULO: 'MANGA DE EMPALME',
                ESTADO: 'Asignado',
                CANTIDAD: 1,
                FECHA_ASIGNACION: '2024-08-15 09:12:34'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await seriesValidator.consultarSerieTelcos('915278', {
        loginCustodio: 'ebarreno',
        estado: 'Asignado'
    });

    assert.equal(result.ok, true);
    assert.equal(result.source, 'historial-custodio');
    assert.equal(result.equipo.no_articulo, '915278');
    assert.equal(result.equipo.custodio_asignado, 'BARRENO MOREJON EDGAR ENRIQUE');
    assert.equal(result.equipo.login_custodio, 'ebarreno');
    assert.equal(result.equipo.estado, 'Asignado');
    assert.equal(result.equipo.estado_naf, 'Asignado');
});

test('validador intenta historial NAF por custodio aunque la consulta por serie responda 400', async () => {
    process.env.TELCOS_SERIES_API_TOKEN = 'token-prueba';
    process.env.TELCOS_SERIES_API_BASE_URL = 'https://apis.i.telconet.net';
    process.env.TELCOS_SERIES_API_PATH = '/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}';
    process.env.TELCOS_SERIES_API_ALT_PATH = '';
    process.env.TELCOS_ASSIGNED_EQUIPMENT_PATH = '/coreUtility/api/operation/dynamic/consultarEquiposAsignadosEmpleadoTN';

    const urls = [];
    global.fetch = async (url) => {
        urls.push(url);
        if (url.includes('consultaElementosClienteTN')) {
            return new Response(JSON.stringify({
                status: 'Error',
                message: 'El campo SERIE es incorrecto o no permitido',
                code: 1
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({
            data: [{
                LOGIN_CUSTODIO: 'ebarreno',
                ARTICULO_ID: '915278',
                NO_ARTICULO: '15-02-01-001',
                TIPO_ARTICULO: 'Materiales',
                DESCRIPCION_ARTICULO: 'MATERIAL NAF',
                ESTADO: 'Asignado'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await seriesValidator.consultarSerieTelcos('915278', {
        loginCustodio: 'ebarreno',
        estado: 'Asignado'
    });

    assert.equal(result.ok, true);
    assert.equal(result.source, 'historial-custodio');
    assert.equal(result.equipo.articulo_id, '915278');
    assert.equal(urls.length, 2);
});
