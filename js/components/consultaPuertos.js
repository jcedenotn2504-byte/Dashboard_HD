(function () {
  const API = window.API || (window.location.origin + '/api');

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function setStatus(message, type) {
    const status = document.getElementById('portsHealth');
    if (!status) {
      return;
    }
    status.textContent = message;
    status.className = 'status-chip ' + (type === 'error' ? 'error' : type === 'success' ? 'success' : 'muted');
  }

  function setResult(html) {
    const result = document.getElementById('puertosResult');
    if (!result) {
      return;
    }
    result.hidden = false;
    result.innerHTML = html;
  }

  function clearResult() {
    const result = document.getElementById('puertosResult');
    if (result) {
      result.hidden = true;
      result.innerHTML = '';
    }
  }

  function getDashboardUser() {
    if (typeof getSessionUser === 'function') {
      return getSessionUser();
    }
    return (localStorage.getItem('skynetSessionUser') || '').trim();
  }

  function setDefaultServerUser() {
    const input = document.getElementById('puertosUsuarioServidor');
    const sessionUser = getDashboardUser();
    if (input && sessionUser && !input.value.trim()) {
      input.value = sessionUser;
    }
  }

  function getSelectedAction() {
    const select = document.getElementById('puertosAccion');
    return select && select.value ? select.value : 'estado';
  }

  function getPayload() {
    return {
      usuarioServidor: document.getElementById('puertosUsuarioServidor').value.trim(),
      passwordServidor: document.getElementById('puertosPasswordServidor').value,
      ubicacion: document.getElementById('puertosUbicacion').value,
      switchNombre: document.getElementById('puertosSwitch').value
    };
  }

  function validatePayload(payload) {
    if (!payload.usuarioServidor || !payload.passwordServidor || !payload.ubicacion || !payload.switchNombre) {
      throw new Error('Completa usuario, clave, ubicacion y switch.');
    }
  }

  function renderSwitchOptions(items) {
    const select = document.getElementById('puertosSwitch');
    if (!select) {
      return;
    }
    if (!items.length) {
      select.innerHTML = '<option value="">Sin switches</option>';
      return;
    }
    select.innerHTML = items.map((item) => (
      '<option value="' + escapeHtml(item.nombre) + '">' + escapeHtml(item.nombre + ' - ' + item.ip) + '</option>'
    )).join('');
  }

  async function loadSwitches(ubicacion) {
    const response = await fetch(API + '/consulta-puertos/switches?ubicacion=' + encodeURIComponent(ubicacion));
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.error || 'No se pudieron cargar los switches.');
    }
    renderSwitchOptions(data.switches || []);
  }

  async function loadLocations() {
    const select = document.getElementById('puertosUbicacion');
    if (!select) {
      return;
    }
    const response = await fetch(API + '/consulta-puertos/ubicaciones');
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.error || 'No se pudieron cargar ubicaciones.');
    }
    const ubicaciones = data.ubicaciones || [];
    select.innerHTML = ubicaciones.map((item) => (
      '<option value="' + escapeHtml(item.codigo) + '">' + escapeHtml(item.codigo + ' - ' + item.nombre) + '</option>'
    )).join('');
    if (ubicaciones[0]) {
      await loadSwitches(ubicaciones[0].codigo);
    }
    setStatus('Switches cargados. Ingresa tus credenciales para consultar.', 'success');
  }

  function renderPortsTable(data) {
    const rows = (data.puertos || []).map((item) => (
      '<tr>' +
      '<td>' + escapeHtml(item.puerto) + '</td>' +
      '<td>' + escapeHtml(item.nombre || '-') + '</td>' +
      '<td>' + escapeHtml(item.status) + '</td>' +
      '<td>' + escapeHtml(item.vlan) + '</td>' +
      '<td>' + escapeHtml(item.duplex || '-') + '</td>' +
      '<td>' + escapeHtml(item.speed || '-') + '</td>' +
      '<td>' + escapeHtml(item.tipo || '-') + '</td>' +
      '</tr>'
    )).join('');

    if (!rows) {
      return '<pre>' + escapeHtml(data.raw || 'La consulta no devolvio puertos parseables.') + '</pre>';
    }

    return (
      '<table><thead><tr>' +
      '<th>Puerto</th><th>Nombre</th><th>Estado</th><th>VLAN</th><th>Duplex</th><th>Speed</th><th>Tipo</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>'
    );
  }

  async function postAction(endpoint, message) {
    const payload = getPayload();
    validatePayload(payload);
    clearResult();
    setStatus(message, 'muted');
    const response = await fetch(API + '/consulta-puertos/' + endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(data.error || 'No se pudo ejecutar la accion.');
    }
    return data;
  }

  async function consultarEstado() {
    try {
      const data = await postAction('estado', 'Consultando estado de puertos...');
      setResult(renderPortsTable(data));
      setStatus('Consulta completa: ' + data.total + ' puertos.', 'success');
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  async function generarBackup() {
    try {
      const data = await postAction('backup', 'Generando backup del switch...');
      setResult(
        '<div class="ports-download">' +
        '<strong>' + escapeHtml(data.fileName) + '</strong>' +
        '<span>Backup generado para ' + escapeHtml(data.switch.nombre) + '.</span>' +
        '<a href="' + escapeHtml(data.downloadUrl) + '" download>Descargar backup</a>' +
        '</div>'
      );
      setStatus('Backup generado correctamente.', 'success');
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  function bindConsultaPuertos() {
    const ubicacion = document.getElementById('puertosUbicacion');
    const estadoButton = document.getElementById('btnEstadoPuertos');
    const backupButton = document.getElementById('btnBackupSwitch');
    if (!ubicacion || !estadoButton || !backupButton) {
      return;
    }

    setDefaultServerUser();

    ubicacion.addEventListener('change', () => {
      clearResult();
      setStatus('Cargando switches...', 'muted');
      loadSwitches(ubicacion.value)
        .then(() => setStatus('Switches cargados.', 'success'))
        .catch((error) => setStatus(error.message, 'error'));
    });

    estadoButton.addEventListener('click', () => {
      if (getSelectedAction() === 'backup') {
        generarBackup();
        return;
      }
      consultarEstado();
    });

    backupButton.addEventListener('click', () => {
      const action = document.getElementById('puertosAccion');
      if (action) {
        action.value = 'backup';
      }
      generarBackup();
    });

    loadLocations().catch((error) => setStatus(error.message, 'error'));
  }

  document.addEventListener('DOMContentLoaded', bindConsultaPuertos);
}());
