const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const certProfiles = require('../services/cert_profiles.service');

test('carga perfiles VPN desde procesos_cert por departamento', () => {
    const result = certProfiles.getProfilesByDepartment({ department: 'radio', type: 'vpn' });
    assert.equal(result.ok, true);
    assert.equal(result.type, 'vpn');
    assert.ok(result.profiles.includes('VPN_TN_RADIO_TECNICO'));
});

test('carga perfiles LAN desde procesos_cert por departamento', () => {
    const result = certProfiles.getProfilesByDepartment({ department: 'help desk', type: 'lan' });
    assert.equal(result.ok, true);
    assert.equal(result.type, 'lan');
    assert.ok(result.profiles.some((profile) => profile.includes('HELPDESK')));
});

test('error si departamento no existe', () => {
    assert.throws(
        () => certProfiles.getProfilesByDepartment({ department: 'departamento inexistente xyz', type: 'vpn' }),
        /No se encontraron perfiles/
    );
});

test('error si perfil no existe para el departamento', () => {
    assert.throws(
        () => certProfiles.assertProfileExists({ department: 'radio', type: 'vpn', profile: 'VPN_NO_EXISTE' }),
        /perfil seleccionado no existe/
    );
});

test('error si target esta vacio se mantiene en admin service', () => {
    const { validateTarget } = require('../services/admin_special_tasks');
    assert.throws(() => validateTarget(''), /target es obligatorio/);
});

test('evita path traversal en busqueda de perfiles', () => {
    assert.throws(
        () => certProfiles.getProfilesByDepartment({ department: '../secret', type: 'vpn' }),
        /Valor invalido/
    );
    assert.throws(
        () => certProfiles.getProfilesByDepartment({ department: 'radio', type: '../vpn' }),
        /Tipo de perfil invalido/
    );
});

test('frontend renderiza tareas de perfil VPN/LAN y no muestra target literal', () => {
    const index = fs.readFileSync('index.html', 'utf8');
    const component = fs.readFileSync('js/components/adminSpecialTasks.js', 'utf8');

    assert.match(index + component, /Asignar Perfil VPN/);
    assert.match(index + component, /Asignar Perfil LAN/);
    assert.match(index + component, /Retirar Perfil VPN/);
    assert.match(index + component, /Retirar Perfil LAN/);
    assert.match(index + component, /Retirar Token Usuario/);
    assert.match(index + component, /Departamento/);
    assert.match(index + component, /Usuario destino/);
    assert.match(index + component, /Perfil a retirar/);
    assert.doesNotMatch(index + component, /\{Target\}/);
    assert.doesNotMatch(index + component, /\{target\}/);
});

test('frontend incluye carga de lista desplegable y ejecucion de perfil', () => {
    const component = fs.readFileSync('js/components/adminSpecialTasks.js', 'utf8');

    assert.match(component, /fetchProfiles/);
    assert.match(component, /cert-profiles/);
    assert.match(component, /execute-profile/);
    assert.match(component, /cert-profile-select/);
});

test('frontend renderiza validador de series', () => {
    const index = fs.readFileSync('index.html', 'utf8');
    const component = fs.readFileSync('js/components/seriesValidator.js', 'utf8');

    assert.match(index, /Validador series/);
    assert.match(index, /seriesValidatorInput/);
    assert.match(component, /Custodio asignado/);
    assert.match(component, /Estado/);
    assert.match(component, /getUsuarioTareas/);
    assert.match(component, /series-validator/);
    assert.match(component, /series-validator/);
    assert.doesNotMatch(fs.readFileSync('js/components/adminSpecialTasks.js', 'utf8'), /erayo/);
});
