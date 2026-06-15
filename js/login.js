const SESSION_USER_KEY = "skynetSessionUser";
const SESSION_TOKEN_KEY = "skynetSessionToken";
const LEGACY_USER_KEY = "skynetUsuario";
const PENDING_PASSWORD_USER_KEY = "skynetPendingPasswordUser";
const PASSWORD_STATUS_KEY = "skynetPasswordStatus";
const API = window.location.origin + "/api";

function normalizeLoginUser(value) {
    return String(value || "").trim().toLowerCase();
}

function getNextUrl() {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") || "index.html";
    return next.startsWith("http") ? "index.html" : next;
}

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("loginForm");
    const input = document.getElementById("loginUser");
    const passwordInput = document.getElementById("loginPassword");
    const status = document.getElementById("loginStatus");
    const existingUser = localStorage.getItem(SESSION_USER_KEY) || localStorage.getItem(LEGACY_USER_KEY) || "";

    if (input && existingUser) {
        input.value = existingUser;
    }

    if (!form || !input) {
        return;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const usuario = normalizeLoginUser(input.value);

        if (!/^[a-z0-9._-]+$/.test(usuario)) {
            if (status) {
                status.textContent = "Usuario invalido.";
                status.className = "status-chip error";
            }
            input.focus();
            return;
        }

        if (status) {
            status.textContent = "Validando sesion...";
            status.className = "status-chip muted";
        }

        const password = passwordInput ? passwordInput.value : "";
        if (!password) {
            status.textContent = "Clave requerida.";
            status.className = "status-chip error";
            passwordInput.focus();
            return;
        }

        try {
            const response = await fetch(API + "/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    usuario,
                    password
                })
            });
            const data = await response.json().catch(() => ({}));

            if (data.passwordExpired && data.usuario) {
                localStorage.setItem(PENDING_PASSWORD_USER_KEY, data.usuario);
                localStorage.setItem(PASSWORD_STATUS_KEY, JSON.stringify(data.passwordStatus || {}));
                window.location.href = "change-password.html?required=1&next=" + encodeURIComponent(getNextUrl());
                return;
            }

            if (!response.ok || !data.usuario) {
                throw new Error(data.msg || "No se pudo iniciar sesion.");
            }

            localStorage.setItem(SESSION_USER_KEY, data.usuario);
            localStorage.removeItem(SESSION_TOKEN_KEY);
            localStorage.setItem(LEGACY_USER_KEY, data.usuario);
            localStorage.removeItem(PENDING_PASSWORD_USER_KEY);
            if (data.passwordStatus) {
                localStorage.setItem(PASSWORD_STATUS_KEY, JSON.stringify(data.passwordStatus));
            }
            window.location.href = getNextUrl();
        } catch (error) {
            if (status) {
                status.textContent = error.message;
                status.className = "status-chip error";
            }
            input.focus();
        }
    });
});
