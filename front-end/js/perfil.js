document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;

  const user = getCurrentUser();

  const nombreUsuario = document.getElementById('nombreUsuario');
  const emailUsuario = document.getElementById('emailUsuario');
  const telefonoUsuario = document.getElementById('telefonoUsuario');
  const perfilForm = document.getElementById('perfilForm');
  const perfilNombre = document.getElementById('perfilNombre');
  const perfilTelefono = document.getElementById('perfilTelefono');
  const perfilError = document.getElementById('perfilError');
  const perfilStatus = document.getElementById('perfilStatus');
  const btnGuardar = document.getElementById('btnGuardarPerfil');
  const listaReportes = document.getElementById('listaReportes');
  const misReportes = document.getElementById('misReportes');
  const reportesEstado = document.getElementById('reportesEstado');

  const perfilActual = {
    nombre: (user && user.nombre) || '',
    email: (user && user.email) || '',
    telefono: ''
  };

  function renderPerfil() {
    if (nombreUsuario) nombreUsuario.textContent = perfilActual.nombre || 'Usuario Agua Vida';
    if (emailUsuario) emailUsuario.textContent = perfilActual.email || '';
    if (telefonoUsuario) {
      telefonoUsuario.textContent = perfilActual.telefono
        ? `Teléfono: ${perfilActual.telefono}`
        : 'Sin teléfono cargado';
    }
  }

  function showProfileError(message, field) {
    if (perfilStatus) perfilStatus.classList.add('d-none');
    if (perfilError) {
      perfilError.textContent = message;
      perfilError.classList.remove('d-none');
      perfilError.focus();
    }
    if (field) field.setAttribute('aria-invalid', 'true');
  }

  function clearFeedback() {
    if (perfilError) {
      perfilError.classList.add('d-none');
      perfilError.textContent = '';
    }
    if (perfilStatus) {
      perfilStatus.classList.add('d-none');
      perfilStatus.textContent = '';
    }
    [perfilNombre, perfilTelefono].forEach((field) => {
      if (field) field.removeAttribute('aria-invalid');
    });
  }

  function showProfileStatus(message) {
    if (perfilError) {
      perfilError.classList.add('d-none');
      perfilError.textContent = '';
    }
    if (perfilStatus) {
      perfilStatus.textContent = message;
      perfilStatus.classList.remove('d-none');
    }
  }

  renderPerfil();
  if (perfilNombre) perfilNombre.value = perfilActual.nombre;

  // Cargar perfil completo desde la API
  (async () => {
    try {
      const perfil = await obtenerPerfil(user.uid);
      perfilActual.nombre = perfil.nombre || perfilActual.nombre;
      perfilActual.email = perfil.email || perfilActual.email;
      perfilActual.telefono = perfil.telefono || '';
      renderPerfil();
      if (perfilNombre && document.activeElement !== perfilNombre) {
        perfilNombre.value = perfilActual.nombre;
      }
      if (perfilTelefono && document.activeElement !== perfilTelefono) {
        perfilTelefono.value = perfilActual.telefono;
      }
    } catch (error) {
      console.error('Error al cargar el perfil:', error);
      showProfileError(
        'No pudimos cargar tu perfil completo. Podés intentar guardar los cambios o recargar la página.'
      );
    }
  })();

  // Edición de nombre y teléfono
  if (perfilForm) {
    [perfilNombre, perfilTelefono].forEach((field) => {
      if (!field) return;
      field.addEventListener('input', () => {
        field.removeAttribute('aria-invalid');
      });
    });

    perfilForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFeedback();

      const nombre = perfilNombre ? perfilNombre.value.trim() : '';
      const telefono = perfilTelefono ? perfilTelefono.value.trim() : '';

      if (nombre.length < 2) {
        showProfileError('Ingresá un nombre de al menos 2 caracteres.', perfilNombre);
        return;
      }

      if (nombre.length > 100) {
        showProfileError('El nombre no puede superar los 100 caracteres.', perfilNombre);
        return;
      }

      if (telefono && !/^[0-9+()\-.\s]{5,30}$/.test(telefono)) {
        showProfileError(
          'El teléfono no es válido. Usá solo números, espacios, guiones, paréntesis o el signo + (entre 5 y 30 caracteres).',
          perfilTelefono
        );
        return;
      }

      if (btnGuardar) btnGuardar.disabled = true;

      try {
        await actualizarPerfil(user.uid, nombre, telefono);
        perfilActual.nombre = nombre;
        perfilActual.telefono = telefono;
        updateSessionValue('userName', nombre);
        renderPerfil();
        showProfileStatus('Perfil actualizado correctamente.');
      } catch (error) {
        console.error('Error al actualizar el perfil:', error);
        const message =
          error && typeof error.message === 'string' && !/failed to fetch|load failed|networkerror/i.test(error.message)
            ? error.message
            : 'No pudimos conectar con el servicio. Probá de nuevo en unos minutos.';
        showProfileError(message);
      } finally {
        if (btnGuardar) btnGuardar.disabled = false;
      }
    });
  }

  // Reportes del usuario
  (async () => {
    try {
      const reportes = await obtenerReportesUsuario(user.uid);
      if (!Array.isArray(reportes)) throw new Error('Respuesta inesperada del servicio');

      if (misReportes) misReportes.textContent = String(reportes.length);
      if (!listaReportes) return;
      listaReportes.textContent = '';

      if (reportes.length === 0) {
        if (reportesEstado) {
          reportesEstado.textContent = 'Todavía no enviaste reportes. Podés crear el primero desde el botón de arriba.';
        }
        return;
      }

      if (reportesEstado) reportesEstado.textContent = 'Estos son tus reportes publicados:';

      const gravedadTexto = { leve: 'Leve', medio: 'Moderado', critico: 'Crítico' };

      reportes.forEach((reporte) => {
        const item = document.createElement('li');
        item.className = 'list-group-item';

        const titulo = document.createElement('strong');
        titulo.textContent = reporte.titulo || 'Reporte sin título';
        item.appendChild(titulo);

        const detalle = document.createElement('div');
        detalle.className = 'small text-muted mt-1';
        const partes = [];
        if (reporte.tipo) partes.push(`Tipo: ${reporte.tipo}`);
        if (reporte.gravedad) partes.push(`Gravedad: ${gravedadTexto[reporte.gravedad] || reporte.gravedad}`);
        if (reporte.estado) partes.push(`Estado: ${reporte.estado}`);
        if (reporte.fecha) {
          const fecha = new Date(reporte.fecha);
          if (!Number.isNaN(fecha.getTime())) {
            partes.push(`Fecha: ${fecha.toLocaleString('es-AR')}`);
          }
        }
        detalle.textContent = partes.join(' · ');
        item.appendChild(detalle);

        if (reporte.ubicacion) {
          const ubicacion = document.createElement('div');
          ubicacion.className = 'small text-muted';
          ubicacion.textContent = reporte.ubicacion;
          item.appendChild(ubicacion);
        }

        listaReportes.appendChild(item);
      });
    } catch (error) {
      console.error('Error al cargar los reportes del usuario:', error);
      if (misReportes) misReportes.textContent = '—';
      if (listaReportes) listaReportes.textContent = '';
      if (reportesEstado) {
        reportesEstado.textContent =
          'No pudimos cargar tus reportes. Revisá tu conexión e intentá de nuevo más tarde.';
      }
    }
  })();
});
