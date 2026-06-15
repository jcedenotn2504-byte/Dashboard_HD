const {
    getAllowedUsers,
    getUserExternalUsername,
    getSessionUser,
    normalizeUser
} = require('./userApiProfiles.service');

function getAllowedUser() {
    return process.env.TASKS_ALLOWED_USER || '';
}

function getRequestedUser(req) {
    const body = req.body || {};
    const query = req.query || {};
    const sessionUser = getSessionUser(req);

    return getUserExternalUsername(sessionUser)
        || body.usuario
        || query.usuario
        || process.env.TASKS_DEFAULT_USER
        || '';
}

function assertAllowedUser(usuario) {
    const allowedUsers = getAllowedUsers();

    if (allowedUsers.length === 0) {
        return usuario;
    }

    if (!allowedUsers.includes(normalizeUser(usuario))) {
        const error = new Error('Operacion bloqueada: solo se permite trabajar con los usuarios ' + allowedUsers.join(', ') + '.');
        error.statusCode = 403;
        throw error;
    }

    return usuario;
}

function assertTaskBelongsToUser(tarea, usuario) {
    if (!tarea || !tarea.usuarioAsignado) {
        return;
    }

    if (normalizeUser(tarea.usuarioAsignado) !== normalizeUser(usuario)) {
        const error = new Error(
            'Operacion bloqueada: la tarea ' +
            (tarea.id || tarea.numero || '') +
            ' pertenece a ' +
            tarea.usuarioAsignado +
            ', no a ' +
            usuario +
            '.'
        );
        error.statusCode = 403;
        throw error;
    }
}

module.exports = {
    assertAllowedUser,
    assertTaskBelongsToUser,
    getAllowedUser,
    getRequestedUser,
    getSessionUser,
    normalizeUser
};
