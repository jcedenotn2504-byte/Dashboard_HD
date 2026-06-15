const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('fs');
const path = require('path');

const sessionAuth = require('../services/sessionAuth.service');
const { getRequestedUser } = require('../services/usuarioSeguro.service');
const {
    getAllowedUsers,
    getUserScopedToken
} = require('../services/userApiProfiles.service');

const originalEnv = { ...process.env };
const tempEnvFile = path.join(__dirname, 'tmp-auth.env');

test.afterEach(() => {
    process.env = { ...originalEnv };
    fs.rmSync(tempEnvFile, { force: true });
});

test('loginDashboardUser firma una sesion para usuarios permitidos', async () => {
    process.env.JWT_SECRET = 'secret-prueba-session-auth';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno,mlomas';
    process.env.DASHBOARD_ALLOW_PASSWORDLESS_LOGIN = 'true';

    const user = await sessionAuth.loginDashboardUser({ usuario: 'JCEDENO' });
    const session = sessionAuth.signSession(user);
    const decoded = sessionAuth.verifySessionToken(session.token);

    assert.equal(session.usuario, 'jcedeno');
    assert.equal(decoded.usuario, 'jcedeno');
});

test('loginDashboardUser rechaza usuarios fuera de TASKS_ALLOWED_USERS', async () => {
    process.env.JWT_SECRET = 'secret-prueba-session-auth';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno';
    process.env.DASHBOARD_ALLOW_PASSWORDLESS_LOGIN = 'true';

    await assert.rejects(
        () => sessionAuth.loginDashboardUser({ usuario: 'mlomas' }),
        /no autorizado/i
    );
});

test('getRequestedUser prioriza el usuario autenticado sobre body/query', () => {
    const usuario = getRequestedUser({
        sessionUser: 'jcedeno',
        body: { usuario: 'mlomas' },
        query: { usuario: 'otro' },
        headers: {}
    });

    assert.equal(usuario, 'jcedeno');
});

test('authenticateRequest acepta token desde cookie HttpOnly', () => {
    process.env.JWT_SECRET = 'secret-prueba-session-auth';
    process.env.TASKS_ALLOWED_USERS = 'jcedeno';
    const session = sessionAuth.signSession({ usuario: 'jcedeno' });

    const decoded = sessionAuth.authenticateRequest({
        headers: {
            cookie: sessionAuth.getSessionCookieName() + '=' + encodeURIComponent(session.token)
        }
    });

    assert.equal(decoded.usuario, 'jcedeno');
});

test('getUserScopedToken acepta alias API_KEY_CERT para CERT', () => {
    process.env.TASKS_ALLOWED_USERS = 'jcedeno';
    process.env.REPAIR_API_REQUIRE_USER_TOKEN = 'true';
    process.env.API_KEY_CERT_JCEDENO = 'token-cert-alias';
    delete process.env.REPAIR_API_USER_JCEDENO_TOKEN;

    assert.equal(getUserScopedToken('REPAIR_API', 'jcedeno', ''), 'token-cert-alias');
});

test('getUserScopedToken prioriza estructura USER por usuario', () => {
    process.env.TASKS_API_REQUIRE_USER_TOKEN = 'true';
    process.env.REPAIR_API_REQUIRE_USER_TOKEN = 'true';
    process.env.USER_PVILLEGAS_USERNAME = 'pvillegas';
    process.env.USER_PVILLEGAS_API_KEY_TASKS = 'token-tasks-pvillegas';
    process.env.USER_PVILLEGAS_API_KEY_CERT = 'token-cert-pvillegas';
    process.env.TASKS_API_USER_PVILLEGAS_TOKEN = 'token-tasks-legacy';
    process.env.REPAIR_API_USER_PVILLEGAS_TOKEN = 'token-cert-legacy';

    assert.equal(getUserScopedToken('TASKS_API', 'pvillegas', ''), 'token-tasks-pvillegas');
    assert.equal(getUserScopedToken('REPAIR_API', 'pvillegas', ''), 'token-cert-pvillegas');
    assert.ok(getAllowedUsers().includes('pvillegas'));
});

test('loginDashboardUser valida password personal por usuario USER', async () => {
    process.env.JWT_SECRET = 'secret-prueba-session-auth';
    process.env.TASKS_ALLOWED_USERS = '';
    process.env.USER_PVILLEGAS_USERNAME = 'pvillegas';
    process.env.USER_PVILLEGAS_API_KEY_TASKS = 'token-tasks-pvillegas';
    process.env.USER_PVILLEGAS_API_KEY_CERT = 'token-cert-pvillegas';
    process.env.USER_PVILLEGAS_PASSWORD_HASH = 'clave-personal';
    process.env.USER_PVILLEGAS_PASSWORD_CREATED_AT = '2026-05-28';
    process.env.DASHBOARD_ALLOW_PASSWORDLESS_LOGIN = 'false';

    const user = await sessionAuth.loginDashboardUser({ usuario: 'pvillegas', password: 'clave-personal' });

    assert.equal(user.usuario, 'pvillegas');
    assert.equal(user.passwordStatus.expired, false);
});

test('getPasswordStatus marca expirado a los 90 dias y aviso en ultimos 10 dias', () => {
    process.env.USER_MLOMAS_USERNAME = 'mlomas';
    process.env.USER_MLOMAS_PASSWORD_CREATED_AT = '2026-01-01';

    const expired = sessionAuth.getPasswordStatus('mlomas', new Date('2026-04-02T00:00:00Z'));
    assert.equal(expired.expired, true);

    const warning = sessionAuth.getPasswordStatus('mlomas', new Date('2026-03-25T00:00:00Z'));
    assert.equal(warning.expired, false);
    assert.equal(warning.warning, true);
});

test('changeDashboardPassword guarda bcrypt y actualiza PASSWORD_CREATED_AT', async () => {
    fs.writeFileSync(tempEnvFile, [
        'USER_PVILLEGAS_USERNAME=pvillegas',
        'USER_PVILLEGAS_PASSWORD_HASH=clave-anterior',
        'USER_PVILLEGAS_PASSWORD_CREATED_AT=2026-01-01'
    ].join('\n') + '\n');

    process.env.DASHBOARD_ENV_FILE = tempEnvFile;
    process.env.TASKS_ALLOWED_USERS = '';
    process.env.USER_PVILLEGAS_USERNAME = 'pvillegas';
    process.env.USER_PVILLEGAS_PASSWORD_HASH = 'clave-anterior';
    process.env.USER_PVILLEGAS_PASSWORD_CREATED_AT = '2026-01-01';
    process.env.DASHBOARD_ALLOW_PASSWORDLESS_LOGIN = 'false';

    const user = await sessionAuth.changeDashboardPassword({
        usuario: 'pvillegas',
        currentPassword: 'clave-anterior',
        newPassword: 'clave-nueva-123'
    });
    const updatedFile = fs.readFileSync(tempEnvFile, 'utf8');

    assert.equal(user.usuario, 'pvillegas');
    assert.match(process.env.USER_PVILLEGAS_PASSWORD_HASH, /^\$2[aby]\$/);
    assert.match(updatedFile, /USER_PVILLEGAS_PASSWORD_HASH=\$2[aby]\$/);
    assert.match(updatedFile, /USER_PVILLEGAS_PASSWORD_CREATED_AT=\d{4}-\d{2}-\d{2}/);
});
