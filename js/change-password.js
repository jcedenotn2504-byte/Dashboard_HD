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

function setStatus(message, isError) {
    const status = document.getElementById("changePasswordStatus");
    if (status) {
        status.textContent = message;
        status.className = "status-chip " + (isError ? "error" : "muted");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("changePasswordForm");
    const userInput = document.getElementById("changePasswordUser");
    const currentInput = document.getElementById("currentPassword");
    const nextInput = document.getElementById("newPassword");
    const confirmInput = document.getElementById("confirmPassword");
    const pendingUser = localStorage.getItem(PENDING_PASSWORD_USER_KEY)
        || localStorage.getItem(SESSION_USER_KEY)
        || localStorage.getItem(LEGACY_USER_KEY)
        || "";

    if (userInput && pendingUser) {
        userInput.value = pendingUser;
    }

    if (!form || !userInput || !currentInput || !nextInput || !confirmInput) {
        return;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const usuario = normalizeLoginUser(userInput.value);
        const currentPassword = currentInput.value;
        const newPassword = nextInput.value;
        const confirmPassword = confirmInput.value;

        if (!/^[a-z0-9._-]+$/.test(usuario)) {
            setStatus("Usuario invalido.", true);
            userInput.focus();
            return;
        }

        if (newPassword !== confirmPassword) {
            setStatus("La confirmacion no coincide.", true);
            confirmInput.focus();
            return;
        }

        if (newPassword.length < 8) {
            setStatus("La nueva clave debe tener al menos 8 caracteres.", true);
            nextInput.focus();
            return;
        }

        setStatus("Actualizando clave...", false);

        try {
            const response = await fetch(API + "/auth/change-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ usuario, currentPassword, newPassword })
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok || !data.usuario) {
                throw new Error(data.msg || "No se pudo actualizar la clave.");
            }

            localStorage.setItem(SESSION_USER_KEY, data.usuario);
            localStorage.setItem(LEGACY_USER_KEY, data.usuario);
            localStorage.removeItem(SESSION_TOKEN_KEY);
            localStorage.removeItem(PENDING_PASSWORD_USER_KEY);
            if (data.passwordStatus) {
                localStorage.setItem(PASSWORD_STATUS_KEY, JSON.stringify(data.passwordStatus));
            }
            window.location.href = getNextUrl();
        } catch (error) {
            setStatus(error.message, true);
            currentInput.focus();
        }
    });
});
