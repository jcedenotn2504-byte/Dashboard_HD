(function () {
  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function setSeriesStatus(message, type) {
    const status = document.getElementById('seriesValidatorStatus');
    if (!status) {
      return;
    }
    status.textContent = message;
    status.className = 'status-chip ' + (type === 'error' ? 'error' : type === 'success' ? 'success' : 'muted');
  }

  function renderSeriesResult(data) {
    const result = document.getElementById('seriesValidatorResult');
    if (!result) {
      return;
    }
    const equipo = data && data.equipo ? data.equipo : {};
    const custodio = equipo.custodio_asignado || equipo.nombre_custodio || equipo.responsable || equipo.login_custodio || 'Sin custodio';
    const estado = equipo.estado || equipo.estado_naf || equipo.estado_telcos || 'Sin estado';
    const serieArticulo = equipo.serie || equipo.articulo_id || equipo.no_articulo || data.serie;
    result.hidden = false;
    result.innerHTML =
      '<div><strong>Serie consultada</strong><span>' + escapeHtml(data.serie || '') + '</span></div>' +
      '<div><strong>Serie / articulo</strong><span>' + escapeHtml(serieArticulo || 'Sin identificador') + '</span></div>' +
      '<div><strong>Custodio asignado</strong><span>' + escapeHtml(custodio) + '</span></div>' +
      '<div><strong>Login custodio</strong><span>' + escapeHtml(equipo.login_custodio || equipo.cliente || 'Sin login') + '</span></div>' +
      '<div><strong>Estado</strong><span>' + escapeHtml(estado) + '</span></div>' +
      '<div><strong>Responsable</strong><span>' + escapeHtml(equipo.responsable || 'Sin responsable') + '</span></div>' +
      '<div><strong>Estado NAF</strong><span>' + escapeHtml(equipo.estado_naf || estado) + '</span></div>' +
      '<div><strong>Estado Telcos</strong><span>' + escapeHtml(equipo.estado_telcos || 'Sin estado') + '</span></div>' +
      '<div><strong>Ubicacion</strong><span>' + escapeHtml(equipo.ubicacion || 'Sin ubicacion') + '</span></div>' +
      '<div><strong>Tipo articulo</strong><span>' + escapeHtml(equipo.tipo_articulo || 'Sin tipo') + '</span></div>' +
      '<div><strong>No. articulo</strong><span>' + escapeHtml(equipo.no_articulo || 'Sin articulo') + '</span></div>' +
      '<div><strong>Articulo ID</strong><span>' + escapeHtml(equipo.articulo_id || 'Sin articulo') + '</span></div>' +
      '<div><strong>Fecha asignacion</strong><span>' + escapeHtml(equipo.fecha_asignacion || 'Sin fecha') + '</span></div>' +
      '<div><strong>Fuente</strong><span>' + escapeHtml(data.source || 'Telcos') + '</span></div>' +
      '<div class="series-result-wide"><strong>Descripcion</strong><span>' + escapeHtml(equipo.descripcion || 'Sin descripcion') + '</span></div>';
  }

  function renderSeriesError(data) {
    const result = document.getElementById('seriesValidatorResult');
    if (!result) {
      return;
    }
    const attempts = Array.isArray(data.attempts) ? data.attempts : [];
    const sources = attempts.map((item) => {
      const matched = item.matchedRows !== undefined ? ', coincidencias ' + item.matchedRows : '';
      return item.name + ': HTTP ' + item.status + ', registros ' + item.rows + matched;
    }).join(' | ');
    result.hidden = false;
    result.innerHTML =
      '<div class="series-result-wide"><strong>Resultado</strong><span>' + escapeHtml(data.error || 'No se encontro informacion.') + '</span></div>' +
      '<div><strong>Serie consultada</strong><span>' + escapeHtml(data.serie || '') + '</span></div>' +
      '<div><strong>Fuentes</strong><span>' + escapeHtml(sources || 'Sin detalle') + '</span></div>' +
      '<div class="series-result-wide"><strong>Recomendacion</strong><span>' + escapeHtml(data.recommendation || 'Valida que el dato ingresado sea la serie fisica del equipo.') + '</span></div>';
  }

  async function consultarSerie() {
    const input = document.getElementById('seriesValidatorInput');
    const custodioInput = document.getElementById('seriesCustodioInput');
    const nombreCustodioInput = document.getElementById('seriesNombreCustodioInput');
    const estadoInput = document.getElementById('seriesEstadoInput');
    const tipoInput = document.getElementById('seriesTipoArticuloInput');
    const result = document.getElementById('seriesValidatorResult');
    const serie = input ? input.value.trim() : '';
    const loginCustodio = (custodioInput && custodioInput.value.trim())
      || (typeof window.getUsuarioTareas === 'function' ? window.getUsuarioTareas() : '');
    const nombreCustodio = nombreCustodioInput ? nombreCustodioInput.value.trim() : '';
    const estado = estadoInput ? estadoInput.value.trim() : '';
    const tipoArticulo = tipoInput ? tipoInput.value.trim() : '';

    if (result) {
      result.hidden = true;
      result.innerHTML = '';
    }
    if (!serie) {
      setSeriesStatus('Pega una serie antes de consultar.', 'error');
      return;
    }

    setSeriesStatus('Consultando serie...', 'muted');
    try {
      const params = new URLSearchParams({ serie });
      if (loginCustodio) {
        params.set('loginCustodio', loginCustodio);
      }
      if (nombreCustodio) {
        params.set('nombreCustodio', nombreCustodio);
      }
      if (estado) {
        params.set('estado', estado);
      }
      if (tipoArticulo) {
        params.set('tipoArticulo', tipoArticulo);
      }
      const response = await fetch((window.API || (window.location.origin + '/api')) + '/series-validator?' + params.toString());
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        renderSeriesError(data);
        setSeriesStatus(data.error || 'No se pudo consultar la serie.', 'error');
        return;
      }
      renderSeriesResult(data);
      setSeriesStatus(data.source === 'historial-custodio' ? 'Custodio y estado encontrados en historial NAF.' : 'Custodio y estado encontrados por serie.', 'success');
    } catch (error) {
      setSeriesStatus(error.message, 'error');
    }
  }

  function initSeriesValidator() {
    const input = document.getElementById('seriesValidatorInput');
    const custodioInput = document.getElementById('seriesCustodioInput');
    const nombreCustodioInput = document.getElementById('seriesNombreCustodioInput');
    const tipoInput = document.getElementById('seriesTipoArticuloInput');
    const button = document.getElementById('seriesValidatorButton');
    if (button) {
      button.addEventListener('click', consultarSerie);
    }
    if (input) {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          consultarSerie();
        }
      });
    }
    [custodioInput, nombreCustodioInput, tipoInput].forEach((field) => {
      if (!field) {
        return;
      }
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          consultarSerie();
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', initSeriesValidator);
  window.initSeriesValidator = initSeriesValidator;
}());
