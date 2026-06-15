window.API = window.location.origin + "/api";
const API = window.API;
const AUTO_REFRESH_MS = 5 * 60 * 1000;
const DEFAULT_USER = "";
const TASK_PAGE_SIZE = 8;
const SESSION_USER_KEY = "skynetSessionUser";
const SESSION_TOKEN_KEY = "skynetSessionToken";
const LEGACY_USER_KEY = "skynetUsuario";
const PENDING_PASSWORD_USER_KEY = "skynetPendingPasswordUser";
const PASSWORD_STATUS_KEY = "skynetPasswordStatus";

let refreshTimer = null;
let taskPaginationState = {
    data: null,
    page: 1
};
let foroReplyState = null;

function setApiStatus(message) {
    const apiStatusMessage = document.getElementById("apiStatusMessage");
    if (apiStatusMessage) {
        apiStatusMessage.textContent = message;
    }
}

function setAutoTaskStatus(message, isError) {
    const autoTaskStatus = document.getElementById("autoTaskStatus");
    if (autoTaskStatus) {
        autoTaskStatus.textContent = message;
        autoTaskStatus.style.background = isError ? "#fee2e2" : "#eafaf5";
        autoTaskStatus.style.color = isError ? "#991b1b" : "#08745d";
    }
}

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function normalizeForm(formulario) {
    const value = String(formulario || "").toUpperCase();

    if (value.includes("07")) {
        return "FOR_HEL_07";
    }

    if (value.includes("13")) {
        return "FOR_HEL_13";
    }

    return "FOR_HEL_08";
}

function getSessionUser() {
    return (localStorage.getItem(SESSION_USER_KEY) || "").trim();
}

function requireSessionUser() {
    const usuario = getSessionUser();
    if (usuario) {
        return usuario;
    }

    localStorage.removeItem(SESSION_TOKEN_KEY);
    const current = window.location.pathname.split("/").pop() || "index.html";
    window.location.href = "login.html?next=" + encodeURIComponent(current + window.location.hash);
    return "";
}

function getSessionHeaders(extra) {
    const usuario = getSessionUser();
    return {
        ...(extra || {}),
        ...(usuario ? { "X-Session-User": usuario, "X-Skynet-User": usuario } : {})
    };
}

function getUsuarioTareas() {
    const sessionUser = getSessionUser();
    if (sessionUser) {
        return sessionUser;
    }

    const input = document.getElementById("usuarioTareas");
    return input ? input.value.trim() : DEFAULT_USER;
}

function setUsuarioTareas(value) {
    const input = document.getElementById("usuarioTareas");
    const usuario = getSessionUser() || String(value || "").trim() || DEFAULT_USER;

    if (input) {
        input.value = usuario;
        input.readOnly = Boolean(getSessionUser());
    }

    if (usuario) {
        localStorage.setItem(LEGACY_USER_KEY, usuario);
    } else {
        localStorage.removeItem(LEGACY_USER_KEY);
    }
}

function bindSessionUi() {
    const sessionUser = requireSessionUser();
    const label = document.getElementById("sessionUserLabel");
    const logout = document.getElementById("btnLogout");

    if (label) {
        label.textContent = sessionUser;
    }

    if (logout) {
        logout.addEventListener("click", () => {
            fetch(API + "/auth/logout", {
                method: "POST",
                headers: getSessionHeaders()
            }).catch(() => {});
            localStorage.removeItem(SESSION_USER_KEY);
            localStorage.removeItem(SESSION_TOKEN_KEY);
            localStorage.removeItem(LEGACY_USER_KEY);
            window.location.href = "login.html";
        });
    }

    return sessionUser;
}

function getCurrentPageTarget() {
    const current = window.location.pathname.split("/").pop() || "index.html";
    return current + window.location.hash;
}

function redirectToPasswordChange(sessionUser) {
    localStorage.setItem(PENDING_PASSWORD_USER_KEY, sessionUser);
    window.location.href = "change-password.html?required=1&next=" + encodeURIComponent(getCurrentPageTarget());
}

function renderPasswordWarning(passwordStatus) {
    const banner = document.getElementById("passwordWarningBanner");
    const text = document.getElementById("passwordWarningText");
    const link = document.getElementById("passwordWarningLink");

    if (!banner || !text) {
        return;
    }

    if (!passwordStatus || !passwordStatus.warning) {
        banner.hidden = true;
        return;
    }

    const days = Number(passwordStatus.daysUntilExpiration || 0);
    text.textContent = "Tu clave vence en " + days + " dia" + (days === 1 ? "" : "s") + ".";
    if (link) {
        link.href = "change-password.html?next=" + encodeURIComponent(getCurrentPageTarget());
    }
    banner.hidden = false;
}

function loadPasswordStatus(sessionUser) {
    fetch(API + "/auth/me", {
        headers: getSessionHeaders(),
        credentials: "same-origin"
    })
        .then(async (response) => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.msg || "Sesion requerida.");
            }
            return data;
        })
        .then((data) => {
            const passwordStatus = data.passwordStatus || {};
            localStorage.setItem(PASSWORD_STATUS_KEY, JSON.stringify(passwordStatus));
            if (passwordStatus.expired) {
                redirectToPasswordChange(data.usuario || sessionUser);
                return;
            }
            renderPasswordWarning(passwordStatus);
        })
        .catch(() => {
            renderPasswordWarning(JSON.parse(localStorage.getItem(PASSWORD_STATUS_KEY) || "{}"));
        });
}

function getEstadoTareas() {
    const select = document.getElementById("estadoTareas");
    return select && select.value ? select.value : "Pausada";
}

function getLimiteTareas() {
    const select = document.getElementById("limiteTareas");
    const parsed = Number(select && select.value ? select.value : 100);
    const allowed = [25, 50, 100, 200];
    return allowed.includes(parsed) ? parsed : 100;
}

function getAccionObservacion() {
    const textarea = document.getElementById("accionObservacion");
    return textarea ? textarea.value.trim() : "";
}

function getFormularioUrl(formulario, tareaId, usuario) {
    const tipo = normalizeForm(formulario);
    const params = "?tareaId=" + encodeURIComponent(tareaId) + "&usuario=" + encodeURIComponent(usuario);

    if (tipo === "FOR_HEL_07") {
        return "for_hel_optico.html?formulario=FOR_HEL_07&tareaId=" + encodeURIComponent(tareaId) + "&usuario=" + encodeURIComponent(usuario);
    }

    if (tipo === "FOR_HEL_13") {
        return "for_hel_13.html?tareaId=" + encodeURIComponent(tareaId) + "&usuario=" + encodeURIComponent(usuario);
    }

    return "helpdesk_final_mejorado.html" + params;
}

function renderFormularioButton(tipo, tarea, usuario, suggested) {
    const label = tipo.replace("_", " ").replace("_", " ");
    const className = "action-inline for-hel" + (suggested === tipo ? " suggested" : "");
    return '<a class="' + className + '" href="' + getFormularioUrl(tipo, tarea.id, usuario) + '">' + escapeHtml(label) + "</a>";
}

function clampTaskPage(page, totalPages) {
    const requestedPage = Number(page) || 1;
    return Math.max(1, Math.min(requestedPage, totalPages));
}

function getVisibleTaskPages(currentPage, totalPages) {
    const pages = new Set([1, totalPages, currentPage, currentPage - 1, currentPage + 1]);
    return Array.from(pages)
        .filter((page) => page >= 1 && page <= totalPages)
        .sort((a, b) => a - b);
}

function renderTaskPagination(totalTasks, currentPage) {
    const totalPages = Math.max(1, Math.ceil(totalTasks / TASK_PAGE_SIZE));
    const start = totalTasks ? ((currentPage - 1) * TASK_PAGE_SIZE) + 1 : 0;
    const end = Math.min(currentPage * TASK_PAGE_SIZE, totalTasks);
    const pageButtons = getVisibleTaskPages(currentPage, totalPages).map((page) => {
        return '<button class="task-page-button' + (page === currentPage ? ' active' : '') + '" type="button" data-task-page="' + page + '">' + page + '</button>';
    }).join("");

    return (
        '<div class="task-pagination">' +
        '<span>Mostrando ' + start + '-' + end + ' de ' + totalTasks + '</span>' +
        '<div class="task-pagination-actions">' +
        '<button class="task-page-button" type="button" data-task-page="' + Math.max(1, currentPage - 1) + '"' + (currentPage <= 1 ? ' disabled' : '') + '>Anterior</button>' +
        pageButtons +
        '<button class="task-page-button" type="button" data-task-page="' + Math.min(totalPages, currentPage + 1) + '"' + (currentPage >= totalPages ? ' disabled' : '') + '>Siguiente</button>' +
        '</div>' +
        '</div>'
    );
}

function renderTareasPendientes(data, page) {
    const container = document.getElementById("tareasPendientesResult");
    if (!container) {
        return;
    }

    const tareas = Array.isArray(data.tareas) ? data.tareas : [];
    const usuario = data.usuario || getUsuarioTareas();
    const totalPages = Math.max(1, Math.ceil(tareas.length / TASK_PAGE_SIZE));
    const currentPage = clampTaskPage(page || 1, totalPages);
    const startIndex = (currentPage - 1) * TASK_PAGE_SIZE;
    const visibleTasks = tareas.slice(startIndex, startIndex + TASK_PAGE_SIZE);

    taskPaginationState = {
        data,
        page: currentPage
    };

    if (tareas.length === 0) {
        container.innerHTML =
            '<div class="task-list-header">' +
            '<p class="api-preview-title">Tareas encontradas</p>' +
            '<span class="task-counter">0 tareas</span>' +
            '</div>' +
            '<div class="task-scroll-body empty">' +
            '<p class="info-text">No se encontraron tareas para este usuario.</p>' +
            '</div>';
        return;
    }

    container.innerHTML =
        '<div class="task-list-header">' +
        '<p class="api-preview-title">Tareas encontradas</p>' +
        '<span class="task-counter">' + tareas.length + ' tareas</span>' +
        '</div>' +
        '<div class="task-scroll-body">' +
        visibleTasks.map((tarea) => {
            const suggested = normalizeForm(tarea.formulario);

            return (
                '<article class="task-card">' +
                '<div class="task-card-head">' +
                '<h3>' + escapeHtml(tarea.numero || tarea.id) + '</h3>' +
                '<span class="task-pill">' + escapeHtml(tarea.estado || data.estado || "Sin estado") + '</span>' +
                '</div>' +
                '<div class="task-context">' +
                '<span><strong>Usuario</strong><br>' + escapeHtml(tarea.usuarioAsignado || usuario) + '</span>' +
                '<span><strong>Fecha ejecución</strong><br>' + escapeHtml(tarea.fechaHoraEjecucion || tarea.fechaHoraCreacion || "Sin fecha") + '</span>' +
                '<span><strong>Cliente</strong><br>' + escapeHtml(tarea.clienteLogin || "Sin cliente") + '</span>' +
                '<span><strong>Elemento</strong><br>' + escapeHtml(tarea.elementoId || "Sin elemento") + '</span>' +
                '<span><strong>Formulario sugerido</strong><br>' + escapeHtml(suggested) + '</span>' +
                '<span><strong>Equipo</strong><br>' + escapeHtml([tarea.marca, tarea.modelo, tarea.serie].filter(Boolean).join(" / ") || tarea.nombreEquipo || "Pendiente") + '</span>' +
                '</div>' +
                '<p><strong>Contexto:</strong> ' + escapeHtml(tarea.detalle || "Sin observación") + '</p>' +
                '<div class="task-actions">' +
                '<button class="task-action" type="button" data-task-action="play" data-task-id="' + escapeHtml(tarea.id) + '">PLAY</button>' +
                '<button class="task-action secondary" type="button" data-task-action="pausar" data-task-id="' + escapeHtml(tarea.id) + '">PAUSAR</button>' +
                renderFormularioButton("FOR_HEL_07", tarea, usuario, suggested) +
                renderFormularioButton("FOR_HEL_08", tarea, usuario, suggested) +
                renderFormularioButton("FOR_HEL_13", tarea, usuario, suggested) +
                '</div>' +
                '</article>'
            );
        }).join("") +
        '</div>' +
        renderTaskPagination(tareas.length, currentPage);

    bindTaskActionButtons();
    bindTaskPaginationButtons();
}

function bindTaskPaginationButtons() {
    document.querySelectorAll("[data-task-page]").forEach((button) => {
        button.addEventListener("click", () => {
            if (button.disabled || !taskPaginationState.data) {
                return;
            }
            renderTareasPendientes(taskPaginationState.data, Number(button.dataset.taskPage));
        });
    });
}

function buildConsultaUrl(usuario, estado, limitValues) {
    return API + "/tareas?usuario=" + encodeURIComponent(usuario) + "&estado=" + encodeURIComponent(estado) + "&limitValues=" + encodeURIComponent(limitValues || getLimiteTareas());
}

async function consultarTareas(silent) {
    const usuario = getUsuarioTareas();
    const estado = getEstadoTareas();
    const limitValues = getLimiteTareas();
    setUsuarioTareas(usuario);

    if (!usuario) {
        throw new Error("Ingresa un usuario Telcos para consultar tareas.");
    }

    if (!silent) {
        setApiStatus("Buscando y pausando nuevas tareas de " + usuario + " en bloques de " + limitValues + "...");
    }

    const response = await fetch(API + "/tareas/sincronizar", {
        method: "POST",
        headers: getSessionHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ usuario, estado, limitValues })
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || data.msg || "No se pudieron sincronizar las tareas.");
    }

    return data;
}

function buscarTareas(silent) {
    const usuario = getUsuarioTareas();
    const estado = getEstadoTareas();
    const limitValues = getLimiteTareas();

    consultarTareas(silent)
        .then((data) => {
            const origen = data.configured ? "API real" : "modo demo";
            const acciones = Array.isArray(data.acciones) && data.acciones.length > 0
                ? " | pausadas automáticamente: " + data.acciones.length
                : "";
            setApiStatus(
                "Consulta completa para " +
                (data.usuario || usuario) +
                ": " +
                (data.total || 0) +
                " tareas en estado " +
                (data.estado || estado) +
                " | " +
                "bloque " +
                (data.limitValues || limitValues) +
                " | " +
                origen +
                acciones +
                "."
            );
            renderTareasPendientes(data, 1);
        })
        .catch((error) => {
            fetch(buildConsultaUrl(usuario, estado, limitValues), {
                headers: getSessionHeaders()
            })
                .then(async (response) => {
                    const data = await response.json().catch(() => ({}));
                    if (!response.ok) {
                        throw new Error(data.error || data.msg || error.message);
                    }
                    return data;
                })
                .then((data) => {
                    setApiStatus("Consulta sin pausa automática para " + usuario + ": " + data.total + " tareas. " + error.message);
                    renderTareasPendientes(data, 1);
                })
                .catch((fallbackError) => setApiStatus(fallbackError.message));
        });
}

function ejecutarAccionTarea(taskId, action) {
    const usuario = getUsuarioTareas();
    const observacion = getAccionObservacion();
    const actionLabel = action === "play" ? "PLAY" : "PAUSAR";

    const ok = window.confirm("Confirmar " + actionLabel + " sobre tarea " + taskId + " para usuario " + usuario + "?");
    if (!ok) {
        return;
    }

    setApiStatus("Enviando " + actionLabel + " para tarea " + taskId + "...");

    fetch(API + "/tareas/" + encodeURIComponent(taskId) + "/" + action, {
        method: "POST",
        headers: getSessionHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ usuario, observacion })
    })
        .then(async (response) => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || data.msg || "No se pudo ejecutar la acción.");
            }
            return data;
        })
        .then((data) => {
            setApiStatus(data.msg || "Acción ejecutada.");
            buscarTareas(true);
        })
        .catch((error) => setApiStatus(error.message));
}

function bindTaskActionButtons() {
    document.querySelectorAll("[data-task-action][data-task-id]").forEach((button) => {
        button.addEventListener("click", () => {
            ejecutarAccionTarea(button.dataset.taskId, button.dataset.taskAction);
        });
    });
}

function setForoStatus(message, isError) {
    const foroStatus = document.getElementById("foroStatus");
    if (foroStatus) {
        foroStatus.textContent = message;
        foroStatus.style.background = isError ? "#fee2e2" : "#f0f3f8";
        foroStatus.style.color = isError ? "#991b1b" : "#637083";
    }
}

function formatForoDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return "Sin fecha";
    }

    return date.toLocaleString("es-EC", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function renderForoMensajes(data) {
    const container = document.getElementById("foroMensajes");
    if (!container) {
        return;
    }

    const mensajes = Array.isArray(data.mensajes) ? data.mensajes : [];
    if (mensajes.length === 0) {
        container.innerHTML = '<p class="info-text">Aun no hay conversaciones registradas.</p>';
        return;
    }

    container.innerHTML = mensajes.map((item) => {
        const mensajeHtml = escapeHtml(item.mensaje).replace(/\n/g, "<br>");
        const respuestas = Array.isArray(item.respuestas) ? item.respuestas : [];
        const respuestasHtml = respuestas.length
            ? '<div class="forum-replies">' + respuestas.map((reply) => {
                return (
                    '<article class="forum-reply">' +
                    '<div class="forum-message-head">' +
                    '<h5>' + escapeHtml(reply.usuario || "usuario") + '</h5>' +
                    '<time datetime="' + escapeHtml(reply.fecha || "") + '">' + escapeHtml(formatForoDate(reply.fecha)) + '</time>' +
                    '</div>' +
                    '<p>' + escapeHtml(reply.mensaje).replace(/\n/g, "<br>") + '</p>' +
                    '</article>'
                );
            }).join("") + '</div>'
            : "";
        return (
            '<article class="forum-message" data-foro-topic-id="' + escapeHtml(item.id || "") + '">' +
            '<div class="forum-message-head">' +
            '<h4>' + escapeHtml(item.titulo || "Conversacion operativa") + '</h4>' +
            '<span>' + escapeHtml(item.usuario || "usuario") + '</span>' +
            '</div>' +
            '<p>' + mensajeHtml + '</p>' +
            '<div class="forum-message-actions">' +
            '<button class="secondary-inline forum-reply-button" type="button" data-foro-reply-id="' + escapeHtml(item.id || "") + '" data-foro-reply-title="' + escapeHtml(item.titulo || "Conversacion operativa") + '">Responder</button>' +
            '<span>' + respuestas.length + ' respuesta' + (respuestas.length === 1 ? '' : 's') + '</span>' +
            '</div>' +
            respuestasHtml +
            '<time datetime="' + escapeHtml(item.fecha || "") + '">' + escapeHtml(formatForoDate(item.fecha)) + '</time>' +
            '</article>'
        );
    }).join("");

    bindForoReplyButtons();
}

function cargarForoMensajes() {
    setForoStatus("Cargando conversaciones...", false);

    return fetch(API + "/foro?limit=100", {
        headers: getSessionHeaders()
    })
        .then(async (response) => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || data.msg || "No se pudo cargar el foro.");
            }
            return data;
        })
        .then((data) => {
            renderForoMensajes(data);
            setForoStatus("Conversaciones actualizadas.", false);
        })
        .catch((error) => setForoStatus(error.message, true));
}

function publicarForoMensaje(event) {
    event.preventDefault();

    const tituloInput = document.getElementById("foroTitulo");
    const mensajeInput = document.getElementById("foroMensaje");
    const titulo = foroReplyState ? ("Re: " + foroReplyState.title) : (tituloInput ? tituloInput.value.trim() : "");
    const mensaje = mensajeInput ? mensajeInput.value.trim() : "";

    if (!mensaje) {
        setForoStatus("Escribe un mensaje antes de publicar.", true);
        return;
    }

    setForoStatus("Publicando mensaje...", false);

    fetch(API + "/foro", {
        method: "POST",
        headers: getSessionHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
            titulo,
            mensaje,
            parentId: foroReplyState ? foroReplyState.id : ""
        })
    })
        .then(async (response) => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || data.msg || "No se pudo publicar el mensaje.");
            }
            return data;
        })
        .then(() => {
            if (tituloInput) {
                tituloInput.value = "";
                tituloInput.disabled = false;
            }
            if (mensajeInput) {
                mensajeInput.value = "";
            }
            clearForoReplyTarget();
            setForoStatus("Mensaje publicado.", false);
            return cargarForoMensajes();
        })
        .catch((error) => setForoStatus(error.message, true));
}

function setForoReplyTarget(id, title) {
    const target = document.getElementById("foroReplyTarget");
    const text = document.getElementById("foroReplyText");
    const tituloInput = document.getElementById("foroTitulo");
    const mensajeInput = document.getElementById("foroMensaje");
    foroReplyState = { id, title };

    if (target) {
        target.hidden = false;
    }
    if (text) {
        text.textContent = "Respondiendo a: " + title;
    }
    if (tituloInput) {
        tituloInput.value = "Re: " + title;
        tituloInput.disabled = true;
    }
    if (mensajeInput) {
        mensajeInput.focus();
    }
}

function clearForoReplyTarget() {
    const target = document.getElementById("foroReplyTarget");
    const text = document.getElementById("foroReplyText");
    const tituloInput = document.getElementById("foroTitulo");
    foroReplyState = null;

    if (target) {
        target.hidden = true;
    }
    if (text) {
        text.textContent = "";
    }
    if (tituloInput) {
        tituloInput.disabled = false;
        tituloInput.value = "";
    }
}

function bindForoReplyButtons() {
    document.querySelectorAll("[data-foro-reply-id]").forEach((button) => {
        button.addEventListener("click", () => {
            setForoReplyTarget(button.dataset.foroReplyId, button.dataset.foroReplyTitle || "Conversacion operativa");
        });
    });
}

function bindForoOperativo() {
    const form = document.getElementById("foroForm");
    const refreshButton = document.getElementById("btnForoActualizar");
    const cancelReplyButton = document.getElementById("btnForoCancelarRespuesta");

    if (form) {
        form.addEventListener("submit", publicarForoMensaje);
    }

    if (refreshButton) {
        refreshButton.addEventListener("click", cargarForoMensajes);
    }

    if (cancelReplyButton) {
        cancelReplyButton.addEventListener("click", clearForoReplyTarget);
    }

    cargarForoMensajes();
}

function bindHeroAudio() {
    const image = document.getElementById("heroHoverImage");
    const audio = document.getElementById("heroHoverAudio");
    const card = image ? image.closest(".hero-card") : null;

    if (!image || !audio) {
        return;
    }

    audio.volume = 0.9;
    audio.load();

    let isHovering = false;
    let isUnlocked = false;

    const unlockAudio = () => {
        if (isUnlocked) {
            return;
        }

        const currentVolume = audio.volume;
        const currentMuted = audio.muted;
        audio.muted = true;
        audio.volume = 0;
        audio.play()
            .then(() => {
                audio.pause();
                audio.currentTime = 0;
                audio.volume = currentVolume;
                audio.muted = currentMuted;
                isUnlocked = true;
            })
            .catch(() => {
                audio.volume = currentVolume;
                audio.muted = currentMuted;
            });
    };

    const playAudio = () => {
        if (isHovering) {
            return;
        }
        isHovering = true;
        audio.muted = false;
        audio.volume = 0.9;
        audio.currentTime = 0;
        audio.play().catch(() => {});
    };

    const stopAudio = () => {
        isHovering = false;
        audio.pause();
        audio.currentTime = 0;
    };

    const hoverTarget = card || image;
    hoverTarget.addEventListener("pointerenter", playAudio);
    hoverTarget.addEventListener("mouseenter", playAudio);
    hoverTarget.addEventListener("pointerleave", stopAudio);
    hoverTarget.addEventListener("mouseleave", stopAudio);
    hoverTarget.addEventListener("click", () => {
        unlockAudio();
        playAudio();
    });
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    document.addEventListener("keydown", unlockAudio, { once: true });
}

function collectAutoTaskPayload(card) {
    const inputs = Array.from(card.querySelectorAll("input"));
    const selects = Array.from(card.querySelectorAll("select"));
    const targets = inputs.map((input) => input.value.trim()).filter(Boolean);
    const opciones = selects.map((select) => select.value).filter(Boolean);

    return {
        accion: card.dataset.autoAction,
        usuarioSolicitante: getUsuarioTareas(),
        target: targets[0] || "",
        targets,
        opciones
    };
}

function ejecutarTareaAutomatica(card) {
    const payload = collectAutoTaskPayload(card);

    if (!payload.target) {
        setAutoTaskStatus("Completa el usuario antes de crear la tarea.", true);
        return;
    }

    setAutoTaskStatus("Creando tarea automática para " + payload.target + "...", false);

    fetch(API + "/tareas-automaticas", {
        method: "POST",
        headers: getSessionHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload)
    })
        .then(async (response) => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || data.msg || "No se pudo crear la tarea automática.");
            }
            return data;
        })
        .then((data) => {
            const state = data.configured ? "creada en Telcos" : "preparada para Telcos";
            const generatedId = data.generatedId ? " | ID: " + data.generatedId : "";
            const requester = data.usuarioSolicitante || (data.payload && data.payload.usuarioSolicitante) || "";
            const requesterText = requester ? " | Solicitante: " + requester : "";
            setAutoTaskStatus("Tarea " + state + ": " + data.payload.detalle + " | Observación: " + data.payload.observaciones + generatedId + requesterText, false);
            card.querySelectorAll("input").forEach((input) => { input.value = ""; });
        })
        .catch((error) => setAutoTaskStatus(error.message, true));
}

function extraerTargetLocal(comando) {
    const text = String(comando || "").trim();
    const reservedWords = new Set(["perfil", "perfiles", "vpn", "vpnuser", "vpngroups", "vpngruops"]);
    const match = text.match(/^(?:perfil|perfiles|vpn|vpnuser|vpngroups|vpngruops)\s*:?\s*\/?([A-Za-z0-9._-]+)$/i)
        || text.match(/^\/?([A-Za-z0-9._-]+)$/);
    if (!match) {
        return "";
    }
    const target = match[1].trim();
    return reservedWords.has(target.toLowerCase()) ? "" : target;
}

function crearPerfilVPNDesdeComando() {
    const input = document.getElementById("certCommand");
    const comando = input ? input.value.trim() : "";

    if (!comando) {
        setAutoTaskStatus("Escribe una tarea CERT. Ejemplo: perfil jcmorales o habilitar usuario jcmorales.", true);
        return;
    }

    const adminId = getUsuarioTareas();
    setAutoTaskStatus("Creando tarea CERT desde: " + comando + "...", false);

    fetch(API + "/admin-special-tasks/execute-natural", {
        method: "POST",
        headers: getSessionHeaders({
            "Content-Type": "application/json",
            "X-Admin-Id": adminId
        }),
        body: JSON.stringify({
            text: comando,
            adminId,
            usuarioSolicitante: adminId
        })
    })
        .then(async (response) => {
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || data.msg || "No se pudo crear la tarea CERT.");
            }
            return data;
        })
        .then((data) => {
            const target = data.target || "";
            const requester = data.requester_id || data.credential_user || data.usuarioSolicitante || "";
            const requesterText = requester ? " | Solicitante: " + requester : "";
            setAutoTaskStatus((data.msg || ("Listo, se creó la tarea para consultar/asignar perfiles VPN del usuario " + target + ".")) + requesterText, false);
            if (input) {
                input.value = "";
            }
        })
        .catch((error) => setAutoTaskStatus(error.message, true));
}

function bindAutoTasks() {
    document.querySelectorAll(".auto-task").forEach((card) => {
        const button = card.querySelector("button");
        if (button) {
            button.addEventListener("click", () => ejecutarTareaAutomatica(card));
        }

        card.querySelectorAll("input").forEach((input) => {
            input.addEventListener("keydown", (event) => {
                if (event.key === "Enter") {
                    event.preventDefault();
                    ejecutarTareaAutomatica(card);
                }
            });
        });
    });

    const btnCrearPerfilVPN = document.getElementById("btnCrearPerfilVPN");
    const certCommand = document.getElementById("certCommand");

    if (btnCrearPerfilVPN) {
        btnCrearPerfilVPN.addEventListener("click", crearPerfilVPNDesdeComando);
    }

    if (certCommand) {
        certCommand.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                crearPerfilVPNDesdeComando();
            }
        });
    }
}

function bindDashboard() {
    const sessionUser = bindSessionUi();
    if (!sessionUser) {
        return;
    }

    loadPasswordStatus(sessionUser);
    bindHeroAudio();

    const hasTaskPanel = Boolean(document.getElementById("tareas-telcos"));
    const hasForumPanel = Boolean(document.getElementById("foroOperativo"));
    const hasCertPanel = Boolean(document.getElementById("consultas-cert"));
    const usuarioInput = document.getElementById("usuarioTareas");
    const btnSincronizarTareas = document.getElementById("btnSincronizarTareas");

    if (!hasTaskPanel && !hasForumPanel && !hasCertPanel) {
        return;
    }

    setUsuarioTareas(sessionUser);

    if (usuarioInput) {
        usuarioInput.addEventListener("change", () => setUsuarioTareas(usuarioInput.value));
    }

    if (btnSincronizarTareas) {
        btnSincronizarTareas.addEventListener("click", () => buscarTareas(false));
    }

    if (hasCertPanel) {
        bindAutoTasks();
    }
    if (hasForumPanel) {
        bindForoOperativo();
    }
    if (hasCertPanel && typeof window.initAdminSpecialTasks === 'function') {
        window.initAdminSpecialTasks();
    }
    if (hasTaskPanel) {
        setApiStatus("Listo para consultar hasta 100 tareas Telcos de " + sessionUser + ".");

        refreshTimer = window.setInterval(() => {
            if (getUsuarioTareas()) {
                buscarTareas(true);
            }
        }, AUTO_REFRESH_MS);
    }
}

window.addEventListener("beforeunload", () => {
    if (refreshTimer) {
        window.clearInterval(refreshTimer);
    }
});

window.getUsuarioTareas = getUsuarioTareas;

document.addEventListener("DOMContentLoaded", bindDashboard);
