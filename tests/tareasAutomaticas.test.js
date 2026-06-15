const assert = require('node:assert/strict');
const test = require('node:test');

const {
    buildPayload,
    buildPerfilVPNPayload,
    extraerTargetPerfilVPN,
    validarUsuarioTarget
} = require('../services/tareasAutomaticas.service');

test('extrae target desde comando perfil con espacio', () => {
    assert.equal(extraerTargetPerfilVPN('perfil jcmorales'), 'jcmorales');
});

test('extrae target desde comando perfil con dos puntos', () => {
    assert.equal(extraerTargetPerfilVPN('perfil: jcmorales'), 'jcmorales');
});

test('extrae target con punto, guion y guion bajo', () => {
    assert.equal(extraerTargetPerfilVPN('perfil jc.morales_hd-1'), 'jc.morales_hd-1');
});

test('rechaza comandos sin target claro', () => {
    assert.equal(extraerTargetPerfilVPN('perfil '), '');
});

test('valida caracteres permitidos de usuario', () => {
    assert.equal(validarUsuarioTarget('jc.morales_hd-1'), true);
});

test('rechaza espacios y caracteres no permitidos', () => {
    assert.equal(validarUsuarioTarget('jc morales'), false);
    assert.equal(validarUsuarioTarget('jc/morales'), false);
    assert.equal(validarUsuarioTarget('jc@morales'), false);
});

test('construye payload fijo para perfil VPN', () => {
    const payload = buildPerfilVPNPayload('jcmorales', 'jcedeno');

    assert.equal(payload.tareaId, 12474);
    assert.equal(payload.ciudad, 'Guayaquil');
    assert.equal(payload.departamento, 'Seguridad Logica');
    assert.equal(payload.usuarioAsignado, 'cvalle');
    assert.equal(payload.responsableVisible, 'Carlos Valle');
    assert.equal(payload.observaciones, 'vpngroups:jcmorales');
});

test('registra solicitante CERT manteniendo tareaId global', () => {
    const originalUsername = process.env.USER_CERT_TEST_USERNAME;
    const originalTaskId = process.env.REPAIR_PROFILE_TASK_ID;

    try {
        process.env.USER_CERT_TEST_USERNAME = 'cert_test';
        process.env.REPAIR_PROFILE_TASK_ID = '12474';

        const payload = buildPerfilVPNPayload('usuario_destino', 'cert_test');

        assert.equal(payload.tareaId, 12474);
        assert.equal(payload.tiposTareaId, 12474);
        assert.equal(payload.loginUsuario, 'cert_test');
        assert.equal(payload.usuarioSolicitante, 'cert_test');
    } finally {
        if (originalUsername === undefined) {
            delete process.env.USER_CERT_TEST_USERNAME;
        } else {
            process.env.USER_CERT_TEST_USERNAME = originalUsername;
        }

        if (originalTaskId === undefined) {
            delete process.env.REPAIR_PROFILE_TASK_ID;
        } else {
            process.env.REPAIR_PROFILE_TASK_ID = originalTaskId;
        }
    }
});

test('construye payload para habilitar usuario', () => {
    const payload = buildPayload({ accion: 'habilitar', target: 'jcmorales' });

    assert.equal(payload.tareaId, 14581);
    assert.equal(payload.tiposTareaId, 14581);
    assert.equal(payload.usuarioAsignado, 'cvalle');
    assert.equal(payload.observaciones, 'enableuser:jcmorales');
    assert.equal(payload.tarea, 'Habilitar Usuario');
});

test('construye payload para desbloquear usuario', () => {
    const payload = buildPayload({ accion: 'desbloquear', target: 'jcmorales' });

    assert.equal(payload.tareaId, 12475);
    assert.equal(payload.usuarioAsignado, 'cvalle');
    assert.equal(payload.observaciones, 'desbloquear:jcmorales');
    assert.equal(payload.tarea, 'Desbloquear Usuario');
});

test('construye payload para asignar token', () => {
    const payload = buildPayload({ accion: 'agregar-token', target: 'jcmorales' });

    assert.equal(payload.tareaId, 12438);
    assert.equal(payload.usuarioAsignado, 'cvalle');
    assert.equal(payload.observaciones, 'addtoken:jcmorales');
    assert.equal(payload.tarea, 'Asignar Token Usuario');
});

test('construye payload para resetear token', () => {
    const payload = buildPayload({ accion: 'resetear-token', target: 'jcmorales' });

    assert.equal(payload.tareaId, 12440);
    assert.equal(payload.usuarioAsignado, 'cvalle');
    assert.equal(payload.observaciones, 'resettoken:jcmorales');
    assert.equal(payload.tarea, 'Resetear Token Usuario');
});

test('construye payload para quitar token', () => {
    const payload = buildPayload({ accion: 'quitar-token', target: 'jcmorales' });

    assert.equal(payload.tareaId, 12439);
    assert.equal(payload.usuarioAsignado, 'cvalle');
    assert.equal(payload.observaciones, 'removetoken:jcmorales');
    assert.equal(payload.tarea, 'Quitar Token Usuario');
});
