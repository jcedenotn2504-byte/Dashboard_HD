const CERT_PANEL_ROWS = [
  { key: 'vpn_groups', title: 'Perfiles de Usuario', action: 'Perfil' },
  { key: 'unlock_user', title: 'Desbloquear Usuario', action: 'Desbloquear' },
  { key: 'enable_user', title: 'Habilitar Usuario', action: 'Activar' },
  { key: 'assign_token', title: 'Asignar Token Usuario', action: 'Agregar Token' },
  { key: 'reset_token', title: 'Resetear Token Usuario', action: 'Resetear Token' },
  { key: 'remove_token', title: 'Retirar Token Usuario', action: 'Retirar Token' }
];

const CERT_PROFILE_ROWS = [
  { key: 'assign_vpn_profile', type: 'vpn', title: 'Asignar Perfil VPN', requiresDepartment: true },
  { key: 'assign_lan_profile', type: 'lan', title: 'Asignar Perfil LAN', requiresDepartment: true },
  { key: 'remove_vpn_profile', type: 'vpn', title: 'Retirar Perfil VPN', requiresDepartment: false },
  { key: 'remove_lan_profile', type: 'lan', title: 'Retirar Perfil LAN', requiresDepartment: false }
];

function escapeAdminHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getAdminRequester() {
  if (typeof window.getUsuarioTareas === 'function') {
    return window.getUsuarioTareas() || 'dashboard';
  }
  return 'dashboard';
}

function getAdminHeaders(extra) {
  const adminId = getAdminRequester();
  return {
    ...(extra || {}),
    'X-Admin-Id': adminId,
    'X-Session-User': adminId,
    'X-Skynet-User': adminId
  };
}

function setAdminTaskState(card, statusClass, statusText, message) {
  const globalStatus = document.getElementById('autoTaskStatus');
  if (globalStatus) {
    globalStatus.textContent = `${statusText}: ${message}`;
    globalStatus.className = `status-chip ${statusClass === 'error' ? 'error' : statusClass === 'success' ? 'success' : 'muted'}`;
  }
  if (card) {
    card.dataset.state = statusClass;
  }
}

function formatAssignment(assignment) {
  const parts = [
    assignment && assignment.ciudad,
    assignment && assignment.departamento,
    assignment && assignment.login_usuario
  ].filter(Boolean);
  return parts.length ? ' | Asignacion: ' + parts.join(' -> ') : '';
}

function formatRequester(data) {
  const requester = data && (data.requester_id || data.credential_user || data.usuarioSolicitante);
  return requester ? ' | Solicitante: ' + requester : '';
}

function createSimpleTaskRow(row, enabledKeys) {
  const available = enabledKeys.has(row.key);
  return `
    <article class="admin-special-task cert-task-card" ${available ? `data-task-key="${escapeAdminHtml(row.key)}"` : 'data-unavailable="true"'}>
      <div class="cert-task-title">
        <span>${escapeAdminHtml(row.title)}</span>
      </div>
      <div class="admin-task-row">
        <span>${escapeAdminHtml(row.action)}</span>
        <input type="text" placeholder="Ingrese usuario" autocomplete="off" spellcheck="false" aria-label="${escapeAdminHtml(row.title)}">
        <button type="button">Ejecutar</button>
      </div>
    </article>
  `;
}

function createProfileTaskRow(row, enabledKeys) {
  const available = enabledKeys.has(row.key);
  const requiresDepartment = row.requiresDepartment !== false;
  const fields = requiresDepartment
    ? `
        <input class="cert-profile-department" type="text" placeholder="Departamento" autocomplete="off" spellcheck="false" aria-label="${escapeAdminHtml(row.title)} departamento">
        <select class="cert-profile-select" aria-label="${escapeAdminHtml(row.title)} perfil">
          <option value="">Seleccione perfil</option>
        </select>
        <input class="cert-profile-target" type="text" placeholder="Usuario destino" autocomplete="off" spellcheck="false" aria-label="${escapeAdminHtml(row.title)} usuario">
      `
    : `
        <span>Retirar</span>
        <input class="cert-profile-target" type="text" placeholder="Usuario destino" autocomplete="off" spellcheck="false" aria-label="${escapeAdminHtml(row.title)} usuario">
        <input class="cert-profile-value" type="text" placeholder="Perfil a retirar" autocomplete="off" spellcheck="false" aria-label="${escapeAdminHtml(row.title)} perfil">
      `;
  return `
    <article class="admin-special-task cert-task-card profile-task" ${available ? `data-profile-key="${escapeAdminHtml(row.key)}" data-profile-type="${escapeAdminHtml(row.type)}" data-profile-requires-department="${requiresDepartment ? 'true' : 'false'}"` : 'data-unavailable="true"'}>
      <div class="cert-task-title">
        <span>${escapeAdminHtml(row.title)}</span>
      </div>
      <div class="admin-task-row admin-task-row-wide">
        ${fields}
        <button type="button">Ejecutar</button>
      </div>
    </article>
  `;
}

function renderCertRows(enabledKeys) {
  return [
    ...CERT_PANEL_ROWS.map((row) => createSimpleTaskRow(row, enabledKeys)),
    ...CERT_PROFILE_ROWS.map((row) => createProfileTaskRow(row, enabledKeys))
  ].join('');
}

function firstInputValue(card) {
  const input = card.querySelector('input');
  return input ? input.value.trim() : '';
}

function clearInputs(card) {
  card.querySelectorAll('input').forEach((input) => {
    input.value = '';
  });
}

async function fetchProfiles(card) {
  const departmentInput = card.querySelector('.cert-profile-department');
  const select = card.querySelector('.cert-profile-select');
  const department = departmentInput ? departmentInput.value.trim() : '';
  const type = card.dataset.profileType;
  if (!department || !select) {
    return;
  }

  select.innerHTML = '<option value="">Buscando...</option>';
  try {
    const params = new URLSearchParams({ department, type });
    const response = await fetch((window.API || (window.location.origin + '/api')) + '/cert-profiles?' + params.toString(), {
      headers: getAdminHeaders()
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !Array.isArray(data.profiles)) {
      throw new Error(data.error || 'No se encontraron perfiles para este departamento');
    }
    select.innerHTML = '<option value="">Seleccione perfil</option>' + data.profiles
      .map((profile) => `<option value="${escapeAdminHtml(profile)}">${escapeAdminHtml(profile)}</option>`)
      .join('');
    setAdminTaskState(card, 'success', 'Perfiles cargados', `${data.profiles.length} perfiles disponibles para ${department}.`);
  } catch (error) {
    select.innerHTML = '<option value="">Seleccione perfil</option>';
    setAdminTaskState(card, 'error', 'Sin perfiles', error.message);
  }
}

function bindProfileLookup(card) {
  const departmentInput = card.querySelector('.cert-profile-department');
  if (!departmentInput) {
    return;
  }

  let lookupTimer = null;
  const scheduleLookup = () => {
    window.clearTimeout(lookupTimer);
    lookupTimer = window.setTimeout(() => fetchProfiles(card), 350);
  };
  departmentInput.addEventListener('input', scheduleLookup);
  departmentInput.addEventListener('blur', () => fetchProfiles(card));
  departmentInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      fetchProfiles(card);
    }
  });
}

async function runAdminSpecialTask(key, target, card) {
  if (!target) {
    setAdminTaskState(card, 'error', 'Error', 'Debes escribir un usuario antes de ejecutar.');
    return;
  }
  const adminId = getAdminRequester();
  setAdminTaskState(card, 'executing', 'Ejecutando', 'Enviando solicitud...');
  try {
    const response = await fetch((window.API || (window.location.origin + '/api')) + '/admin-special-tasks/execute', {
      method: 'POST',
      headers: getAdminHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ key, target, adminId, usuarioSolicitante: adminId })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.error || 'No se pudo ejecutar la tarea especial.');
    }
    setAdminTaskState(card, 'success', 'Exito', `ID de tarea: ${data.external_case_id || 'n/a'} | Objetivo: ${data.target}${formatAssignment(data.assignment)}${formatRequester(data)}`);
    clearInputs(card);
  } catch (error) {
    setAdminTaskState(card, 'error', 'Error', error.message);
  }
}

async function runProfileTask(card) {
  const department = (card.querySelector('.cert-profile-department') || {}).value || '';
  const selectProfile = (card.querySelector('.cert-profile-select') || {}).value || '';
  const typedProfile = (card.querySelector('.cert-profile-value') || {}).value || '';
  const profile = selectProfile || typedProfile;
  const target = (card.querySelector('.cert-profile-target') || {}).value || '';
  const requiresDepartment = card.dataset.profileRequiresDepartment !== 'false';
  if (requiresDepartment && !department.trim()) {
    setAdminTaskState(card, 'error', 'Error', 'Escribe el departamento.');
    return;
  }
  if (!profile.trim()) {
    setAdminTaskState(card, 'error', 'Error', requiresDepartment ? 'Selecciona un perfil disponible.' : 'Escribe el perfil a retirar.');
    return;
  }
  if (!target.trim()) {
    setAdminTaskState(card, 'error', 'Error', 'Escribe el usuario destino.');
    return;
  }

  const adminId = getAdminRequester();
  setAdminTaskState(card, 'executing', 'Ejecutando', 'Creando tarea de perfil...');
  try {
    const response = await fetch((window.API || (window.location.origin + '/api')) + '/admin-special-tasks/execute-profile', {
      method: 'POST',
      headers: getAdminHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        key: card.dataset.profileKey,
        department,
        profile,
        target,
        adminId,
        usuarioSolicitante: adminId
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.error || 'No se pudo crear la tarea de perfil.');
    }
    setAdminTaskState(card, 'success', 'Exito', `ID de tarea: ${data.external_case_id || 'n/a'} | ${data.profile} | Usuario: ${data.target}${formatAssignment(data.assignment)}${formatRequester(data)}`);
    clearInputs(card);
  } catch (error) {
    setAdminTaskState(card, 'error', 'Error', error.message);
  }
}

function bindAdminSpecialTaskEvents() {
  document.querySelectorAll('.admin-special-task').forEach((card) => {
    const button = card.querySelector('button');
    if (card.classList.contains('profile-task')) {
      bindProfileLookup(card);
    }

    const execute = () => {
      if (card.dataset.unavailable === 'true') {
        setAdminTaskState(card, 'error', 'No configurada', 'Esta opcion aun no tiene task_id o catalogo activo.');
        return;
      }
      if (card.classList.contains('profile-task')) {
        runProfileTask(card);
        return;
      }
      runAdminSpecialTask(card.dataset.taskKey, firstInputValue(card), card);
    };

    if (button) {
      button.addEventListener('click', execute);
    }
    card.querySelectorAll('input, select').forEach((field) => {
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !field.classList.contains('cert-profile-department')) {
          event.preventDefault();
          execute();
        }
      });
    });
  });
}

async function loadAdminSpecialTasks() {
  const container = document.getElementById('adminSpecialTasksContainer');
  if (!container) {
    return;
  }
  try {
    const response = await fetch((window.API || (window.location.origin + '/api')) + '/admin-special-tasks', {
      headers: getAdminHeaders()
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.error || data.msg || 'Sesion requerida para cargar el catalogo CERT.');
    }
    const tasks = Array.isArray(data.tasks) ? data.tasks : [];
    const enabledKeys = new Set(tasks.map((task) => task.key));
    container.innerHTML = renderCertRows(enabledKeys);
    bindAdminSpecialTaskEvents();
  } catch (error) {
    bindAdminSpecialTaskEvents();
    setAdminTaskState(null, 'error', 'Error', 'No se pudo validar el catalogo CERT: ' + error.message);
  }
}

function initAdminSpecialTasks() {
  loadAdminSpecialTasks();
}

window.initAdminSpecialTasks = initAdminSpecialTasks;
window.runAdminSpecialTask = runAdminSpecialTask;
