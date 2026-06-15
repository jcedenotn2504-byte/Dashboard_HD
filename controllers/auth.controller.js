const pool = require('../db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const sessionAuth = require('../services/sessionAuth.service');

function getSessionCookieOptions() {
    const secureCookie = process.env.DASHBOARD_COOKIE_SECURE === undefined
        ? process.env.NODE_ENV === 'production'
        : process.env.DASHBOARD_COOKIE_SECURE === 'true';

    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: secureCookie
    };
}

function attachSession(res, session) {
    res.cookie(sessionAuth.getSessionCookieName(), session.token, getSessionCookieOptions());
    return session;
}

function attachDashboardSession(res, user) {
    return {
        ...attachSession(res, sessionAuth.signSession(user)),
        passwordStatus: user.passwordStatus || sessionAuth.getPasswordStatus(user.usuario)
    };
}

function handleAuthError(res, error) {
    res.status(error.statusCode || 500).json({
        msg: error.message || 'No se pudo iniciar sesion.'
    });
}

exports.login = async (req, res) => {
    const { email, password, usuario, username } = req.body || {};

    if (usuario || username) {
        try {
            const user = await sessionAuth.loginDashboardUser({
                usuario: usuario || username,
                password
            });

            if (user.passwordStatus && user.passwordStatus.expired) {
                return res.json({
                    usuario: user.usuario,
                    passwordExpired: true,
                    passwordStatus: user.passwordStatus
                });
            }

            return res.json(attachDashboardSession(res, user));
        } catch (error) {
            return handleAuthError(res, error);
        }
    }

    try {
        const user = await pool.query('SELECT * FROM usuarios WHERE email=$1', [email]);

        if (user.rows.length === 0) {
            return res.status(400).json({ msg: 'Usuario no existe' });
        }

        const valid = await bcrypt.compare(password, user.rows[0].password);

        if (!valid) {
            return res.status(400).json({ msg: 'Contrasena incorrecta' });
        }

        const token = jwt.sign({ id: user.rows[0].id }, process.env.JWT_SECRET);

        return res.json({ token });
    } catch (error) {
        return handleAuthError(res, error);
    }
};

exports.me = (req, res) => {
    res.json({
        usuario: req.sessionUser,
        passwordStatus: sessionAuth.getPasswordStatus(req.sessionUser),
        user: {
            usuario: req.sessionUser
        }
    });
};

exports.changePassword = async (req, res) => {
    try {
        const user = await sessionAuth.changeDashboardPassword({
            usuario: req.body.usuario,
            currentPassword: req.body.currentPassword,
            newPassword: req.body.newPassword
        });

        return res.json(attachDashboardSession(res, user));
    } catch (error) {
        return handleAuthError(res, error);
    }
};

exports.logout = (req, res) => {
    res.clearCookie(sessionAuth.getSessionCookieName(), getSessionCookieOptions());
    res.json({ ok: true });
};
