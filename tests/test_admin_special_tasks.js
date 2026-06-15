const assert = require('node:assert/strict');
const test = require('node:test');
const {
    AdminSpecialTaskDefinition,
    assertAdminUser,
    detectAdminSpecialTaskRequest,
    getEnabledAdminSpecialTasks,
    resolveRepairCredentialUser
} = require('../services/admin_special_tasks');
const repairTasksApi = require('../services/repair_tasks_api');

test('solo muestra enabled=true en las tareas especiales', async () => {
    const tasks = await getEnabledAdminSpecialTasks();
    assert.equal(tasks.length, 11);
    assert.ok(tasks.every((task) => task.enabled === true));
    const keys = tasks.map((task) => task.key);
    assert.ok(keys.includes('remove_token'));
    assert.ok(keys.includes('remove_vpn_profile'));
    assert.ok(keys.includes('remove_lan_profile'));
});

test('el dashboard no bloquea tareas CERT por usuario administrador', () => {
    assert.equal(assertAdminUser('JCedeno'), 'jcedeno');
    assert.equal(assertAdminUser(''), 'dashboard');
});

test('tareas especiales usan credencial CERT del solicitante por defecto', () => {
    const originalRepairUser = process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER;
    const originalUseRequester = process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN;

    try {
        delete process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER;
        delete process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN;
        assert.equal(resolveRepairCredentialUser('mgproano'), 'mgproano');

        process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN = 'false';
        assert.equal(resolveRepairCredentialUser('MGProano'), '');

        process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN = 'true';
        assert.equal(resolveRepairCredentialUser('MGProano'), 'mgproano');

        process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER = 'jcedeno';
        assert.equal(resolveRepairCredentialUser('mgproano'), 'jcedeno');
    } finally {
        if (originalRepairUser === undefined) {
            delete process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER;
        } else {
            process.env.ADMIN_SPECIAL_TASKS_REPAIR_USER = originalRepairUser;
        }

        if (originalUseRequester === undefined) {
            delete process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN;
        } else {
            process.env.ADMIN_SPECIAL_TASKS_USE_REQUESTER_TOKEN = originalUseRequester;
        }
    }
});

test('summarizeApiErrorPayload extrae mensaje util de respuesta externa', () => {
    assert.equal(
        repairTasksApi.summarizeApiErrorPayload({ payload: { message: 'La tarea ya existe para el usuario.' } }),
        'La tarea ya existe para el usuario.'
    );
    assert.equal(
        repairTasksApi.summarizeApiErrorPayload(' conflicto detectado \n por Telcos '),
        'conflicto detectado por Telcos'
    );
});

test('tareas disabled no se detectan', () => {
    assert.equal(detectAdminSpecialTaskRequest('reset mfa del usuario jcedeno'), null);
    assert.equal(detectAdminSpecialTaskRequest('reset vpn del usuario jcedeno'), null);
});

test('detecta asignar token', () => {
    let match = detectAdminSpecialTaskRequest('asignar token jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'assign_token');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('asignaro token CValle');
    assert.ok(match);
    assert.equal(match.definition.key, 'assign_token');
    assert.equal(match.target, 'cvalle');
});

test('detecta desbloquear usuario', () => {
    let match = detectAdminSpecialTaskRequest('desbloquear usuario jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'unlock_user');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('unlockuser: CValle');
    assert.ok(match);
    assert.equal(match.definition.key, 'unlock_user');
    assert.equal(match.target, 'cvalle');
});

test('detecta habilitar usuario', () => {
    let match = detectAdminSpecialTaskRequest('habilita jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'enable_user');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('habilitar usuario erayo');
    assert.ok(match);
    assert.equal(match.definition.key, 'enable_user');
    assert.equal(match.target, 'erayo');
});

test('detecta inhabilitar usuario', () => {
    let match = detectAdminSpecialTaskRequest('inhabilitar jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'disable_user');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('disableuser: cvalle');
    assert.ok(match);
    assert.equal(match.definition.key, 'disable_user');
    assert.equal(match.target, 'cvalle');

    match = detectAdminSpecialTaskRequest('desactivar usuario kisoto');
    assert.ok(match);
    assert.equal(match.definition.key, 'disable_user');
    assert.equal(match.target, 'kisoto');
});

test('detecta resetear token', () => {
    let match = detectAdminSpecialTaskRequest('resetear token jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'reset_token');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('resettoken: erayo');
    assert.ok(match);
    assert.equal(match.definition.key, 'reset_token');
    assert.equal(match.target, 'erayo');
});

test('detecta retirar token', () => {
    let match = detectAdminSpecialTaskRequest('retirar token jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'remove_token');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('removetoken: erayo');
    assert.ok(match);
    assert.equal(match.definition.key, 'remove_token');
    assert.equal(match.target, 'erayo');
});

test('detecta perfil VPN', () => {
    let match = detectAdminSpecialTaskRequest('perfil jcedeno');
    assert.ok(match);
    assert.equal(match.definition.key, 'vpn_groups');
    assert.equal(match.target, 'jcedeno');

    match = detectAdminSpecialTaskRequest('perfil del usuario cvalle');
    assert.ok(match);
    assert.equal(match.definition.key, 'vpn_groups');
    assert.equal(match.target, 'cvalle');

    match = detectAdminSpecialTaskRequest('consultar perfil erayo');
    assert.ok(match);
    assert.equal(match.definition.key, 'vpn_groups');
    assert.equal(match.target, 'erayo');
});

test('vpn_groups no captura frases de flujo de departamento', () => {
    assert.equal(detectAdminSpecialTaskRequest('agregar un usuario a un perfil de radio'), null);
    assert.equal(detectAdminSpecialTaskRequest('poner a un usuario en un perfil de radio'), null);
});

test('buildAdminSpecialTaskPayload genera custom_observacion correcto', () => {
    const definition = new AdminSpecialTaskDefinition({
        key: 'reset_mfa',
        enabled: true,
        task_id: 2222,
        asset_label: 'usuario mfa',
        trigger_patterns: ['reset mfa (?P<target>[a-z0-9._-]+)'],
        observation_template: 'resetmfa:{target}',
        success_title: 'Reset MFA',
        case_subject_prefix: 'RESET_MFA',
        case_status: 'reset_mfa_task',
        assignment_login_usuario: 'cvalle',
        assignment_ciudad: 'Guayaquil',
        assignment_departamento: 'Seguridad Logica'
    });

    const payload = repairTasksApi.buildAdminSpecialTaskPayload(definition, 'JCedeno');

    assert.equal(payload.asset_type, 'special_admin_task');
    assert.equal(payload.asset_label, 'usuario mfa');
    assert.equal(payload.request_kind, 'reset_mfa');
    assert.equal(payload.task_id, 2222);
    assert.equal(payload.custom_observacion, 'resetmfa:jcedeno');
    assert.equal(payload.assignment_login_usuario, 'cvalle');
    assert.equal(payload.assignment_ciudad, 'Guayaquil');
    assert.equal(payload.assignment_departamento, 'Seguridad Logica');
});

test('buildAdminSpecialTaskPayload soporta tareas activas', () => {
    const samples = [
        ['unlock_user', 12475, 'usuario', 'unlockuser:{target}', 'unlockuser:jcedeno'],
        ['assign_token', 12438, 'usuario token', 'addtoken:{target}', 'addtoken:jcedeno'],
        ['enable_user', 14581, 'usuario', 'enableuser:{target}', 'enableuser:jcedeno'],
        ['disable_user', 14582, 'usuario', 'disableuser:{target}', 'disableuser:jcedeno'],
        ['reset_token', 12440, 'usuario token', 'resettoken:{target}', 'resettoken:jcedeno'],
        ['remove_token', 12439, 'usuario token', 'removetoken:{target}', 'removetoken:jcedeno'],
        ['vpn_groups', 12474, 'usuario vpn', 'vpngroups:{target}', 'vpngroups:jcedeno']
    ];

    for (const [key, taskId, assetLabel, template, expectedObservation] of samples) {
        const definition = new AdminSpecialTaskDefinition({
            key,
            enabled: true,
            task_id: taskId,
            asset_label: assetLabel,
            trigger_patterns: [`${key} (?P<target>[a-z0-9._-]+)`],
            observation_template: template,
            success_title: key,
            case_subject_prefix: key.toUpperCase(),
            case_status: `${key}_task`,
            assignment_login_usuario: 'cvalle',
            assignment_ciudad: 'Guayaquil',
            assignment_departamento: 'Seguridad Logica'
        });

        const payload = repairTasksApi.buildAdminSpecialTaskPayload(definition, 'JCedeno');
        assert.equal(payload.task_id, taskId);
        assert.equal(payload.custom_observacion, expectedObservation);
    }
});

test('buildAdminSpecialTaskPayload soporta perfil VPN/LAN con variables', () => {
    const vpnDefinition = new AdminSpecialTaskDefinition({
        key: 'assign_vpn_profile',
        enabled: true,
        task_id: 0,
        asset_label: 'usuario vpn',
        trigger_patterns: ['assign vpn (?P<target>[a-z0-9._-]+)'],
        observation_template: 'addtovpn:{target}:{profile}',
        success_title: 'VPN profile',
        case_subject_prefix: 'ASSIGN_VPN_PROFILE',
        case_status: 'assign_vpn_profile_task'
    });
    const lanDefinition = new AdminSpecialTaskDefinition({
        key: 'assign_lan_profile',
        enabled: true,
        task_id: 0,
        asset_label: 'usuario lan',
        trigger_patterns: ['assign lan (?P<target>[a-z0-9._-]+)'],
        observation_template: 'addtovpn:{target}:{profile}',
        success_title: 'LAN profile',
        case_subject_prefix: 'ASSIGN_LAN_PROFILE',
        case_status: 'assign_lan_profile_task'
    });
    const removeVpnDefinition = new AdminSpecialTaskDefinition({
        key: 'remove_vpn_profile',
        enabled: true,
        task_id: 12437,
        asset_label: 'usuario vpn',
        trigger_patterns: ['remove vpn (?P<target>[a-z0-9._-]+)'],
        observation_template: 'removefromvpn:{target}:{profile}',
        success_title: 'Remove VPN profile',
        case_subject_prefix: 'REMOVE_VPN_PROFILE',
        case_status: 'remove_vpn_profile_task'
    });
    const removeLanDefinition = new AdminSpecialTaskDefinition({
        key: 'remove_lan_profile',
        enabled: true,
        task_id: 12437,
        asset_label: 'usuario lan',
        trigger_patterns: ['remove lan (?P<target>[a-z0-9._-]+)'],
        observation_template: 'removefromvpn:{target}:{profile}',
        success_title: 'Remove LAN profile',
        case_subject_prefix: 'REMOVE_LAN_PROFILE',
        case_status: 'remove_lan_profile_task'
    });

    const vpnPayload = repairTasksApi.buildAdminSpecialTaskPayload(vpnDefinition, 'JCedeno', {
        department: 'Radio',
        profile: 'VPN_TN_RADIO_TECNICO'
    });
    const lanPayload = repairTasksApi.buildAdminSpecialTaskPayload(lanDefinition, 'JCedeno', {
        department: 'Help Desk',
        profile: 'LAN_CCDE_HELPDESK'
    });
    const removeVpnPayload = repairTasksApi.buildAdminSpecialTaskPayload(removeVpnDefinition, 'JCedeno', {
        profile: 'VPN_TN_RADIO_TECNICO'
    });
    const removeLanPayload = repairTasksApi.buildAdminSpecialTaskPayload(removeLanDefinition, 'JCedeno', {
        profile: 'LAN_CCDE_HELPDESK'
    });

    assert.equal(vpnPayload.custom_observacion, 'addtovpn:jcedeno:VPN_TN_RADIO_TECNICO');
    assert.equal(lanPayload.custom_observacion, 'addtovpn:jcedeno:LAN_CCDE_HELPDESK');
    assert.equal(removeVpnPayload.task_id, 12437);
    assert.equal(removeLanPayload.task_id, 12437);
    assert.equal(removeVpnPayload.custom_observacion, 'removefromvpn:jcedeno:VPN_TN_RADIO_TECNICO');
    assert.equal(removeLanPayload.custom_observacion, 'removefromvpn:jcedeno:LAN_CCDE_HELPDESK');
});
