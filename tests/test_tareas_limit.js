const assert = require('node:assert/strict');
const test = require('node:test');
const tareasApi = require('../services/tareasApi.service');

const originalEnv = { ...process.env };
const originalFetch = global.fetch;

test.afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
});

function clearUserTaskEnv(...users) {
    for (const user of users) {
        const suffix = String(user).toUpperCase();
        delete process.env['TASKS_API_USER_' + suffix + '_BASE_URL'];
        delete process.env['TASKS_API_USER_' + suffix + '_TOKEN'];
        delete process.env['TASKS_API_USER_' + suffix + '_EMPRESA_ID'];
        delete process.env['TASKS_API_USER_' + suffix + '_LIMIT_VALUES'];
        delete process.env['API_KEY_TAREAS_' + suffix];
        delete process.env['API_KEY_TASKS_' + suffix];
        delete process.env['USER_' + suffix + '_USERNAME'];
        delete process.env['USER_' + suffix + '_API_KEY_TASKS'];
        delete process.env['USER_' + suffix + '_API_KEY_CERT'];
    }
}

test('listarTareasPorUsuario permite solicitar mas de 25 tareas', async () => {
    clearUserTaskEnv('jcedeno');
    process.env.TASKS_API_TOKEN = 'token-prueba';
    process.env.TASKS_API_USER_JCEDENO_TOKEN = 'token-prueba';
    process.env.TASKS_API_BASE_URL = 'https://apis.test';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno';
    process.env.TASKS_API_LIST_PATH = '/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}';

    let requestedUrl = '';
    global.fetch = async (url, options) => {
        requestedUrl = url;
        assert.equal(options.headers.Authorization, 'Bearer token-prueba');
        return new Response(JSON.stringify({
            data: [{
                id: 'TAREA-1',
                estado: 'Pausada',
                usuarioAsignado: 'jcedeno'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await tareasApi.listarTareasPorUsuario('jcedeno', 'Pausada', {
        limitValues: 100
    });

    assert.equal(requestedUrl, 'https://apis.test/tareas?page=1&limitValues=100&usuarioAsignado=jcedeno&estado=Pausada');
    assert.equal(result.limitValues, '100');
    assert.equal(result.tareas.length, 1);
});

test('listarTareasPorUsuario ordena las tareas mas actuales primero', async () => {
    clearUserTaskEnv('jcedeno');
    process.env.TASKS_API_TOKEN = 'token-prueba';
    process.env.TASKS_API_USER_JCEDENO_TOKEN = 'token-prueba';
    process.env.TASKS_API_BASE_URL = 'https://apis.test';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno';
    process.env.TASKS_API_LIST_PATH = '/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}';

    global.fetch = async () => new Response(JSON.stringify({
        data: [
            {
                id: 'TAREA-ANTIGUA',
                estado: 'Pausada',
                usuarioAsignado: 'jcedeno',
                fechaHoraCreacion: '01/05/2026 08:00:00'
            },
            {
                id: 'TAREA-NUEVA',
                estado: 'Pausada',
                usuarioAsignado: 'jcedeno',
                fechaHoraCreacion: '2026-05-25T15:30:00Z'
            }
        ]
    }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
    });

    const result = await tareasApi.listarTareasPorUsuario('jcedeno', 'Pausada', {
        limitValues: 100
    });

    assert.deepEqual(result.tareas.map((task) => task.id), ['TAREA-NUEVA', 'TAREA-ANTIGUA']);
});

test('listarTareasPorUsuario usa configuracion especifica por usuario cuando existe', async () => {
    clearUserTaskEnv('mlomas');
    process.env.TASKS_API_TOKEN = 'token-general';
    process.env.TASKS_API_BASE_URL = 'https://apis.general';
    process.env.TASKS_API_USER_MLOMAS_TOKEN = 'token-mlomas';
    process.env.TASKS_API_USER_MLOMAS_BASE_URL = 'https://apis.mlomas';
    process.env.TASKS_ALLOWED_USERS = 'mlomas';
    process.env.TASKS_API_LIST_PATH = '/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}';

    let requestedUrl = '';
    global.fetch = async (url, options) => {
        requestedUrl = url;
        assert.equal(options.headers.Authorization, 'Bearer token-mlomas');
        return new Response(JSON.stringify({
            data: [{
                id: 'TAREA-MLOMAS',
                estado: 'Pausada',
                usuarioAsignado: 'mlomas'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await tareasApi.listarTareasPorUsuario('mlomas', 'Pausada', {
        limitValues: 100
    });

    assert.equal(requestedUrl, 'https://apis.mlomas/tareas?page=1&limitValues=100&usuarioAsignado=mlomas&estado=Pausada');
    assert.equal(result.tareas[0].usuarioAsignado, 'mlomas');
});

test('listarTareasPorUsuario acepta alias API_KEY_TAREAS por usuario', async () => {
    clearUserTaskEnv('jcedeno');
    process.env.TASKS_API_TOKEN = 'token-general';
    process.env.TASKS_API_BASE_URL = 'https://apis.general';
    process.env.API_KEY_TAREAS_JCEDENO = 'token-alias-jcedeno';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno';
    process.env.TASKS_API_LIST_PATH = '/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}';
    delete process.env.TASKS_API_USER_JCEDENO_TOKEN;

    global.fetch = async (url, options) => {
        assert.equal(options.headers.Authorization, 'Bearer token-alias-jcedeno');
        return new Response(JSON.stringify({
            data: [{
                id: 'TAREA-ALIAS',
                estado: 'Pausada',
                usuarioAsignado: 'jcedeno'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await tareasApi.listarTareasPorUsuario('jcedeno', 'Pausada', {
        limitValues: 100
    });

    assert.equal(result.tareas[0].id, 'TAREA-ALIAS');
});

test('listarTareasPorUsuario acepta estructura USER_API_KEY_TASKS por usuario', async () => {
    clearUserTaskEnv('pvillegas');
    process.env.TASKS_API_TOKEN = 'token-general';
    process.env.TASKS_API_BASE_URL = 'https://apis.general';
    process.env.USER_PVILLEGAS_USERNAME = 'pvillegas';
    process.env.USER_PVILLEGAS_API_KEY_TASKS = 'token-user-pvillegas';
    process.env.TASKS_API_LIST_PATH = '/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}';

    let requestedUrl = '';
    global.fetch = async (url, options) => {
        requestedUrl = url;
        assert.equal(options.headers.Authorization, 'Bearer token-user-pvillegas');
        return new Response(JSON.stringify({
            data: [{
                id: 'TAREA-PVILLEGAS',
                estado: 'Pausada',
                usuarioAsignado: 'pvillegas'
            }]
        }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    };

    const result = await tareasApi.listarTareasPorUsuario('pvillegas', 'Pausada', {
        limitValues: 100
    });

    assert.equal(requestedUrl, 'https://apis.general/tareas?page=1&limitValues=100&usuarioAsignado=pvillegas&estado=Pausada');
    assert.equal(result.tareas[0].id, 'TAREA-PVILLEGAS');
});

test('listarTareasPorUsuario bloquea fallback global cuando falta token por usuario', async () => {
    clearUserTaskEnv('mlomas');
    process.env.TASKS_API_TOKEN = 'token-general';
    process.env.TASKS_API_BASE_URL = 'https://apis.general';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno,mlomas';
    delete process.env.TASKS_API_USER_MLOMAS_TOKEN;

    await assert.rejects(
        () => tareasApi.listarTareasPorUsuario('mlomas', 'Pausada', { limitValues: 100 }),
        /TASKS_API_USER_MLOMAS_TOKEN/
    );
});

test('normalizeLimitValues protege el limite maximo de tareas', () => {
    assert.equal(tareasApi.normalizeLimitValues('500'), '200');
    assert.equal(tareasApi.normalizeLimitValues('bad-value'), '25');
});
