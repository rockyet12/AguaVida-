// Formulario de Reportes con Multi-Step
let currentStep = 1;
let mapInstance = null;
let marker = null;
let lastInvalidField = null;
const uploadedPhotos = [];

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// Inicializar formulario
document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;

  const form = document.getElementById('reportForm');
  if (!form) return;

  // Event listeners para los botones de paso
  document.querySelectorAll('.next-step').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (validateCurrentStep()) {
        goToStep(currentStep + 1);
      }
    });
  });

  document.querySelectorAll('.prev-step').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      goToStep(currentStep - 1);
    });
  });

  // Submit del formulario
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitReport();
  });

  // Upload de fotos
  const fotosInput = document.getElementById('fotos');
  if (fotosInput) fotosInput.addEventListener('change', handlePhotosUpload);

  // Al corregir un campo se limpia el error de ese paso
  form.addEventListener('input', handleFieldEdit);
  form.addEventListener('change', handleFieldEdit);

  // Iniciar lógica de pasos
  initializeStepLogic();
});

// ============================================
// VALIDACIÓN POR PASO
// ============================================

function validateCurrentStep() {
  switch (currentStep) {
    case 1: {
      const tituloInput = document.getElementById('titulo');
      const tipoInput = document.getElementById('tipo');
      const descripcionInput = document.getElementById('descripcion');
      const gravedadInput = document.querySelector('input[name="gravedad"]:checked');

      const titulo = tituloInput ? tituloInput.value.trim() : '';
      const tipo = tipoInput ? tipoInput.value : '';
      const descripcion = descripcionInput ? descripcionInput.value.trim() : '';

      if (!titulo) {
        showStepError('Ingresá un título para el reporte.', tituloInput);
        return false;
      }
      if (titulo.length < 5) {
        showStepError('El título debe tener al menos 5 caracteres.', tituloInput);
        return false;
      }
      if (!tipo) {
        showStepError('Seleccioná un tipo de problema.', tipoInput);
        return false;
      }
      if (!descripcion) {
        showStepError('Contanos qué está pasando en el lugar.', descripcionInput);
        return false;
      }
      if (descripcion.length < 20) {
        showStepError('La descripción debe tener al menos 20 caracteres.', descripcionInput);
        return false;
      }
      if (!gravedadInput) {
        showStepError(
          'Seleccioná el nivel de gravedad del problema.',
          document.querySelector('input[name="gravedad"]')
        );
        return false;
      }
      return true;
    }

    case 2: {
      const ubicacionInput = document.getElementById('ubicacion');
      const latitud = document.getElementById('latitud')?.value;
      const longitud = document.getElementById('longitud')?.value;
      const mapContainer = document.getElementById('map');

      if (!ubicacionInput || !ubicacionInput.value.trim()) {
        showStepError('Ingresá una dirección o una referencia del lugar.', ubicacionInput);
        return false;
      }
      if (!latitud || !longitud) {
        showStepError('Tocá el mapa para elegir la ubicación del problema.', mapContainer);
        return false;
      }
      return true;
    }

    case 3:
      return true; // Las fotos son opcionales

    default:
      return true;
  }
}

// ============================================
// MENSAJES DE ERROR ACCESIBLES
// ============================================

function clearInvalidField() {
  if (lastInvalidField) {
    lastInvalidField.removeAttribute('aria-invalid');
    lastInvalidField = null;
  }
}

function getStepErrorBox() {
  const step = document.getElementById(`step-${currentStep}`);
  if (!step) return null;
  let box = step.querySelector('.step-error');
  if (!box) {
    box = document.createElement('div');
    box.className = 'alert alert-danger step-error';
    box.setAttribute('role', 'alert');
    box.setAttribute('aria-live', 'assertive');
    box.tabIndex = -1;
    step.insertBefore(box, step.firstChild);
  }
  return box;
}

function showStepError(message, field) {
  clearInvalidField();
  const box = getStepErrorBox();
  if (!box) return;

  box.textContent = message;
  box.hidden = false;

  if (field && typeof field.focus === 'function') {
    field.setAttribute('aria-invalid', 'true');
    lastInvalidField = field;
    field.focus();
  } else {
    box.focus();
  }
}

function clearStepError() {
  const box = getStepErrorBox();
  if (box) {
    box.hidden = true;
    box.textContent = '';
  }
  clearInvalidField();
}

function clearAllStepErrors() {
  document.querySelectorAll('#reportForm .step-error').forEach((box) => {
    box.hidden = true;
    box.textContent = '';
  });
  clearInvalidField();
}

function handleFieldEdit(event) {
  const target = event.target;
  if (!target || typeof target.closest !== 'function') return;
  if (target.getAttribute('aria-invalid') === 'true') {
    target.removeAttribute('aria-invalid');
    if (lastInvalidField === target) lastInvalidField = null;
  }
  const step = target.closest('.form-step');
  if (!step) return;
  const box = step.querySelector('.step-error');
  if (box && !box.hidden) {
    box.hidden = true;
    box.textContent = '';
  }
}

// ============================================
// NAVEGACIÓN ENTRE PASOS
// ============================================

function goToStep(step) {
  if (step < 1 || step > 4) return;

  clearAllStepErrors();

  // Actualizar indicadores de pasos
  document.querySelectorAll('.step').forEach((s) => {
    s.classList.remove('active');
    s.removeAttribute('aria-current');
  });
  const stepIndicator = document.querySelector(`[data-step="${step}"]`);
  if (stepIndicator) {
    stepIndicator.classList.add('active');
    stepIndicator.setAttribute('aria-current', 'step');
  }

  // Ocultar paso actual y mostrar el nuevo
  document.querySelectorAll('.form-step').forEach((s) => s.classList.remove('active'));
  const targetStep = document.getElementById(`step-${step}`);
  if (targetStep) targetStep.classList.add('active');

  currentStep = step;

  // Actualizar review al llegar al paso 4
  if (step === 4) {
    updateReview();
  }

  // Inicializar mapa en paso 2
  if (step === 2 && !mapInstance) {
    setTimeout(initializeMap, 100);
  }

  // Scroll al formulario
  const form = document.querySelector('.report-form');
  if (form) form.scrollIntoView({ behavior: 'smooth' });
}

function initializeStepLogic() {
  goToStep(1);
}

// ============================================
// MAPA Y UBICACIÓN
// ============================================

function initializeMap() {
  const mapContainer = document.getElementById('map');
  if (!mapContainer || mapInstance) return;

  const config = window.AGUAVIDA_CONFIG || {};
  const center = config.defaultMapCenter || { lat: -34.6037, lng: -58.3816 };
  const defaultCenter = [center.lat, center.lng];
  const defaultZoom = config.defaultMapZoom || 13;

  mapInstance = L.map('map').setView(defaultCenter, defaultZoom);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(mapInstance);

  const geoStatus = document.getElementById('geoStatus');
  function setGeoStatus(message, type) {
    if (!geoStatus) return;
    geoStatus.textContent = message;
    geoStatus.className = `alert py-2 ${type === 'warning' ? 'alert-warning' : 'alert-info'}`;
  }

  if (!navigator.geolocation) {
    setGeoStatus(
      'Tu navegador no permite geolocalización. Tocá el mapa para elegir la ubicación.',
      'warning'
    );
  } else {
    setGeoStatus(
      'Buscando tu ubicación… También podés tocar el mapa para elegir la ubicación.',
      'info'
    );
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        mapInstance.setView([lat, lng], 15);
        addMapMarker(lat, lng);
        setGeoStatus(
          'Usamos tu ubicación actual. Si no es correcta, tocá el mapa para ajustar el punto.',
          'info'
        );
      },
      (error) => {
        mapInstance.setView(defaultCenter, defaultZoom);
        let message;
        if (error && error.code === 1) {
          message =
            'No nos diste permiso para usar tu ubicación. El mapa quedó centrado en Buenos Aires (CABA); tocá el mapa para elegir la ubicación.';
        } else if (error && error.code === 2) {
          message =
            'No pudimos obtener tu ubicación. El mapa quedó centrado en Buenos Aires (CABA); tocá el mapa para elegir la ubicación.';
        } else if (error && error.code === 3) {
          message =
            'La búsqueda de tu ubicación tardó demasiado. El mapa quedó centrado en Buenos Aires (CABA); tocá el mapa para elegir la ubicación.';
        } else {
          message =
            'No pudimos obtener tu ubicación. El mapa quedó centrado en Buenos Aires (CABA); tocá el mapa para elegir la ubicación.';
        }
        setGeoStatus(message, 'warning');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  // Evento al hacer click en el mapa
  mapInstance.on('click', (e) => {
    addMapMarker(e.latlng.lat, e.latlng.lng);
    setGeoStatus(
      'Ubicación marcada en el mapa. Podés ajustarla tocando otro punto.',
      'info'
    );
  });
}

function addMapMarker(lat, lng) {
  if (marker) {
    mapInstance.removeLayer(marker);
  }

  marker = L.marker([lat, lng], {
    icon: L.icon({
      iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
      shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      iconSize: [25, 41],
      shadowSize: [41, 41],
      iconAnchor: [12, 41],
      shadowAnchor: [12, 41],
      popupAnchor: [1, -34]
    })
  }).addTo(mapInstance);

  marker
    .bindPopup(`<b>Reporte aquí</b><br>Lat: ${lat.toFixed(4)}<br>Lng: ${lng.toFixed(4)}`)
    .openPopup();

  const latInput = document.getElementById('latitud');
  const lngInput = document.getElementById('longitud');
  if (latInput) latInput.value = lat.toFixed(6);
  if (lngInput) lngInput.value = lng.toFixed(6);
}

// ============================================
// FOTOS (hasta 5, se suman a las ya elegidas)
// ============================================

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result);
    reader.onerror = () => reject(new Error('read-error'));
    reader.readAsDataURL(file);
  });
}

function showPhotoMessage(message, type) {
  const status = document.getElementById('photoStatus');
  if (!status) return;
  status.textContent = message;
  status.className = `alert alert-${type || 'info'} mt-3 mb-0`;
  status.hidden = false;
}

function hidePhotoMessage() {
  const status = document.getElementById('photoStatus');
  if (status) {
    status.hidden = true;
    status.textContent = '';
  }
}

async function handlePhotosUpload(e) {
  const input = e.target;
  const selected = Array.from(input.files || []);
  input.value = ''; // Permite volver a elegir el mismo archivo más adelante

  if (selected.length === 0) return;

  const messages = [];
  let added = 0;

  for (const file of selected) {
    if (uploadedPhotos.length >= MAX_PHOTOS) {
      messages.push('Solo se permiten hasta 5 fotos por reporte.');
      break;
    }
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      messages.push(`«${file.name}» no es una imagen permitida (JPEG, PNG, WebP o GIF).`);
      continue;
    }
    if (file.size > MAX_FILE_SIZE) {
      messages.push(`«${file.name}» supera los 5 MB.`);
      continue;
    }
    const key = `${file.name}|${file.size}|${file.lastModified || 0}`;
    if (uploadedPhotos.some((photo) => photo.key === key)) {
      messages.push(`«${file.name}» ya estaba adjunta.`);
      continue;
    }
    try {
      const dataUrl = await readFileAsDataURL(file);
      uploadedPhotos.push({ key, file, dataUrl });
      added += 1;
    } catch {
      messages.push(`No se pudo leer «${file.name}».`);
    }
  }

  renderPhotoPreview();

  const parts = [];
  if (added > 0) {
    parts.push(`Se agregaron ${added} ${added === 1 ? 'foto' : 'fotos'}. Total: ${uploadedPhotos.length}/5.`);
  }
  if (messages.length > 0) parts.push(messages.join(' '));

  if (parts.length > 0) {
    showPhotoMessage(parts.join(' '), messages.length > 0 ? 'warning' : 'info');
  } else {
    hidePhotoMessage();
  }
}

// Dibuja las miniaturas con DOM seguro (sin innerHTML ni handlers inline)
function renderPhotoPreview() {
  const preview = document.getElementById('photoPreview');
  if (!preview) return;

  preview.textContent = '';

  uploadedPhotos.forEach((photo, index) => {
    const photoItem = document.createElement('div');
    photoItem.className = 'photo-item';

    const img = document.createElement('img');
    img.src = photo.dataUrl;
    img.alt = `Foto ${index + 1}`;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'delete-btn';
    button.setAttribute('aria-label', `Eliminar foto ${index + 1}`);

    const icon = document.createElement('i');
    icon.className = 'fas fa-trash';
    icon.setAttribute('aria-hidden', 'true');
    button.appendChild(icon);

    button.addEventListener('click', () => removePhoto(index));

    photoItem.appendChild(img);
    photoItem.appendChild(button);
    preview.appendChild(photoItem);
  });
}

function removePhoto(index) {
  uploadedPhotos.splice(index, 1);
  renderPhotoPreview();
  showPhotoMessage(`Foto eliminada. Total: ${uploadedPhotos.length}/5.`, 'info');
}

// ============================================
// RESUMEN Y ENVÍO
// ============================================

function updateReview() {
  const titulo = document.getElementById('titulo')?.value || '';
  const tipoSelect = document.getElementById('tipo');
  const tipo = tipoSelect ? tipoSelect.value : '';
  const descripcion = document.getElementById('descripcion')?.value || '';
  const gravedadInput = document.querySelector('input[name="gravedad"]:checked');
  const gravedad = gravedadInput ? gravedadInput.value : '';
  const ubicacion = document.getElementById('ubicacion')?.value || '';
  const latitud = document.getElementById('latitud')?.value || '';
  const longitud = document.getElementById('longitud')?.value || '';

  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  setText('review-titulo', titulo);
  setText(
    'review-tipo',
    tipoSelect && tipoSelect.selectedIndex >= 0
      ? tipoSelect.options[tipoSelect.selectedIndex].text
      : tipo
  );
  setText('review-descripcion', descripcion);

  const gravedadText = {
    leve: '🟢 Leve',
    medio: '🟡 Moderado',
    critico: '🔴 Crítico'
  };
  setText('review-gravedad', gravedadText[gravedad] || 'Sin definir');
  setText('review-ubicacion', ubicacion);
  setText('review-coords', `${latitud}, ${longitud}`);

  // Mostrar fotos en review
  const reviewPhotos = document.getElementById('review-fotos');
  if (!reviewPhotos) return;
  reviewPhotos.textContent = '';
  if (uploadedPhotos.length === 0) {
    const empty = document.createElement('small');
    empty.className = 'text-muted';
    empty.textContent = 'Sin fotos adjuntas';
    reviewPhotos.appendChild(empty);
  } else {
    uploadedPhotos.forEach((photo, index) => {
      const img = document.createElement('img');
      img.src = photo.dataUrl;
      img.alt = `Foto ${index + 1}`;
      img.style.width = '80px';
      img.style.height = '80px';
      img.style.objectFit = 'cover';
      img.style.borderRadius = '8px';
      reviewPhotos.appendChild(img);
    });
  }
}

function friendlyErrorMessage(error) {
  const message =
    typeof error === 'string'
      ? error
      : error && typeof error.message === 'string'
        ? error.message
        : '';
  if (!message || /failed to fetch|load failed|networkerror|network request failed/i.test(message)) {
    return 'No pudimos conectar con el servicio. Probá de nuevo en unos minutos.';
  }
  return message;
}

async function submitReport() {
  const titulo = document.getElementById('titulo')?.value.trim() || '';
  const tipo = document.getElementById('tipo')?.value || '';
  const descripcion = document.getElementById('descripcion')?.value.trim() || '';
  const gravedadInput = document.querySelector('input[name="gravedad"]:checked');
  const gravedad = gravedadInput ? gravedadInput.value : '';
  const ubicacion = document.getElementById('ubicacion')?.value.trim() || '';
  const latitud = parseFloat(document.getElementById('latitud')?.value);
  const longitud = parseFloat(document.getElementById('longitud')?.value);

  if (!gravedad || !Number.isFinite(latitud) || !Number.isFinite(longitud)) {
    showStepError('Faltan datos del reporte. Revisá los pasos anteriores antes de enviar.');
    return;
  }

  try {
    // Crear FormData con fotos
    const formData = new FormData();
    formData.append('titulo', titulo);
    formData.append('tipo', tipo);
    formData.append('descripcion', descripcion);
    formData.append('gravedad', gravedad);
    formData.append('ubicacion', ubicacion);
    formData.append('lat', latitud);
    formData.append('lng', longitud);

    // Agregar fotos
    uploadedPhotos.forEach((photo) => {
      formData.append('fotos', photo.file);
    });

    // Obtener UID del usuario autenticado
    const uid = readSessionValue('userUID') || '';
    formData.append('uid', uid);

    // Enviar a la API con el token de sesión
    const response = await fetch(`${API_BASE_URL}/reportes`, {
      method: 'POST',
      headers: { ...authHeaders() },
      body: formData
    });

    if (response.status === 401) {
      handleUnauthorized();
      showStepError('Tu sesión expiró. Volvé a iniciar sesión para enviar el reporte.');
      return;
    }

    if (response.ok) {
      await response.json();
      clearAllStepErrors();
      showSuccess('¡Reporte enviado! Redirigiendo al mapa...');

      // Limpiar formulario
      const form = document.getElementById('reportForm');
      if (form) form.reset();
      uploadedPhotos.length = 0;
      renderPhotoPreview();
      hidePhotoMessage();

      // Redirigir después de 2 segundos
      setTimeout(() => {
        window.location.href = '/mapa.html';
      }, 2000);
    } else {
      let error = {};
      try {
        error = await response.json();
      } catch {
        error = {};
      }
      showStepError(error.error || 'No pudimos enviar el reporte. Revisá los datos e intentá de nuevo.');
    }
  } catch (error) {
    console.error('Error al enviar el reporte:', error);
    showStepError(friendlyErrorMessage(error));
  }
}

// Mostrar éxito
function showSuccess(message) {
  const successDiv = document.getElementById('successMessage');
  if (!successDiv) return;
  const text = successDiv.querySelector('[data-success-text]');
  if (text) text.textContent = message;
  successDiv.className = 'alert alert-success alert-dismissible fade show';
  successDiv.style.display = 'block';
  successDiv.focus?.();
}
