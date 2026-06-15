const adminSpecialTasks = require('../services/admin_special_tasks');
const certProfiles = require('../services/cert_profiles.service');
const logger = require('../services/logger.service');

function handleError(res, fallbackMessage, error) {
    const status = error.statusCode || 500;
    logger.logError(fallbackMessage, {
        status,
        error: error.message,
        apiResponseSummary: error.apiResponseSummary || ''
    }).catch(() => {});
    res.status(status).json({ ok: false, error: error.message || fallbackMessage });
}

function getRequesterId(req) {
    return adminSpecialTasks.resolveRequesterId(req) || 'dashboard';
}

function getProfileTypeFromKey(key) {
    if (key === 'assign_lan_profile' || key === 'remove_lan_profile') {
        return 'lan';
    }
    if (key === 'assign_vpn_profile' || key === 'remove_vpn_profile') {
        return 'vpn';
    }
    return '';
}

function assertProfileValue(profile) {
    const value = String(profile || '').trim();
    if (!value) {
        const error = new Error('El campo profile es obligatorio.');
        error.statusCode = 400;
        throw error;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(value)) {
        const error = new Error('Perfil invalido. Usa solo letras, numeros, punto, guion o guion bajo.');
        error.statusCode = 400;
        throw error;
    }
    return value;
}

exports.listAdminSpecialTasks = async (req, res) => {
    try {
        const tasks = await adminSpecialTasks.getEnabledAdminSpecialTasks();
        res.json({ ok: true, tasks });
    } catch (error) {
        handleError(res, 'No se pudo cargar el catalogo de tareas especiales CERT.', error);
    }
};

exports.detectAdminSpecialTask = async (req, res) => {
    const text = (req.body && (req.body.text || req.body.q)) || req.query.text || req.query.q || '';
    try {
        const match = adminSpecialTasks.detectAdminSpecialTaskRequest(text);
        if (!match) {
            return res.json({ ok: true, match: null });
        }
        res.json({
            ok: true,
            match: {
                key: match.definition.key,
                target: match.target,
                success_title: match.definition.success_title,
                task_id: match.definition.task_id
            }
        });
    } catch (error) {
        handleError(res, 'Error al detectar la tarea especial de admin.', error);
    }
};

exports.executeAdminSpecialTask = async (req, res) => {
    const { key, target } = req.body || {};
    if (!key || typeof key !== 'string') {
        return res.status(400).json({ ok: false, error: 'El campo key es obligatorio.' });
    }
    try {
        const adminId = getRequesterId(req);
        const result = await adminSpecialTasks.executeAdminSpecialTask(key, target, { adminId });
        res.json(result);
    } catch (error) {
        handleError(res, 'Error al ejecutar la tarea especial de admin.', error);
    }
};

exports.executeAdminSpecialTaskFromText = async (req, res) => {
    const text = (req.body && (req.body.text || req.body.q)) || '';
    try {
        const adminId = getRequesterId(req);
        const match = adminSpecialTasks.detectAdminSpecialTaskRequest(text);
        if (!match) {
            return res.status(400).json({
                ok: false,
                error: 'No se detecto una tarea especial CERT valida en el texto.'
            });
        }
        const result = await adminSpecialTasks.executeAdminSpecialTaskMatch(match, { adminId });
        res.json(result);
    } catch (error) {
        handleError(res, 'Error al ejecutar la tarea especial de admin desde texto.', error);
    }
};

exports.executeProfileTask = async (req, res) => {
    const { key, department, profile, target } = req.body || {};
    try {
        const adminId = getRequesterId(req);
        const type = getProfileTypeFromKey(key);
        if (!type) {
            return res.status(400).json({ ok: false, error: 'Key de perfil invalida.' });
        }
        const isAssignProfileTask = key === 'assign_lan_profile' || key === 'assign_vpn_profile';
        const resolved = isAssignProfileTask
            ? certProfiles.assertProfileExists({ department, profile, type })
            : { department: '', profile: assertProfileValue(profile), type };
        const normalizedTarget = adminSpecialTasks.validateTarget(target);
        const result = await adminSpecialTasks.executeAdminSpecialTask(key, normalizedTarget, {
            adminId,
            templateValues: {
                department: resolved.department,
                profile: resolved.profile
            },
            subjectSuffix: [resolved.department, resolved.profile, normalizedTarget].filter(Boolean).join(' / ')
        });
        res.json({
            ...result,
            department: resolved.department,
            profile: resolved.profile,
            target: normalizedTarget
        });
    } catch (error) {
        handleError(res, 'Error al ejecutar la tarea especial de perfil.', error);
    }
};
