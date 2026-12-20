// Formulario de Reportes con Multi-Step
let currentStep = 1;
let mapInstance = null;
let marker = null;
const uploadedPhotos = [];

// Inicializar formulario
document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;

  const form = document.getElementById('reportForm');
  
  // Event listeners para los botones de paso
  document.querySelectorAll('.next-step').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (validateCurrentStep()) {
        goToStep(currentStep + 1);
      }
    });
  });

  document.querySelectorAll('.prev-step').forEach(btn => {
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
  document.getElementById('fotos').addEventListener('change', handlePhotosUpload);

  // Iniciar mapa cuando se llegue al paso 2
  initializeStepLogic();
});

// Validar paso actual
function validateCurrentStep() {
  switch(currentStep) {
    case 1:
      const titulo = document.getElementById('titulo').value;
      const tipo = document.getElementById('tipo').value;
      const descripcion = document.getElementById('descripcion').value;
      const gravedad = document.querySelector('input[name="gravedad"]:checked');

      if (!titulo.trim()) {
        showError('Por favor ingresa un título');
        return false;
      }
      if (titulo.length < 5) {
        showError('El título debe tener al menos 5 caracteres');
        return false;
      }
      if (!tipo) {
        showError('Por favor selecciona un tipo de problema');
        return false;
      }
      if (!descripcion.trim()) {
        showError('Por favor describe el problema');
        return false;
      }
      if (descripcion.length < 20) {
        showError('La descripción debe tener al menos 20 caracteres');
        return false;
      }
      if (!gravedad) {
        showError('Por favor selecciona el nivel de gravedad');
        return false;
      }
      return true;

    case 2:
      const ubicacion = document.getElementById('ubicacion').value;
      const latitud = document.getElementById('latitud').value;
      const longitud = document.getElementById('longitud').value;

      if (!ubicacion.trim()) {
        showError('Por favor ingresa una dirección');
        return false;
      }
      if (!latitud || !longitud) {
        showError('Por favor ubica el problema en el mapa');
        return false;
      }
      return true;

    case 3:
      return true; // Las fotos son opcionales

    default:
      return true;
  }
}

// Cambiar de paso
function goToStep(step) {
  if (step < 1 || step > 4) return;

  // Actualizar indicadores de pasos
  document.querySelectorAll('.step').forEach(s => s.classList.remove('active'));
  document.querySelector(`[data-step="${step}"]`).classList.add('active');

  // Ocultar paso actual y mostrar el nuevo
  document.querySelectorAll('.form-step').forEach(s => s.classList.remove('active'));
  document.getElementById(`step-${step}`).classList.add('active');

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
  document.querySelector('.report-form').scrollIntoView({ behavior: 'smooth' });
}

// Inicializar lógica de pasos
function initializeStepLogic() {
  // Ir al primer paso
  goToStep(1);
}

// Inicializar mapa
function initializeMap() {
  const mapContainer = document.getElementById('map');
  
  if (!mapContainer) return;

  // Crear mapa centrado en coordenada por defecto
  mapInstance = L.map('map').setView([40.4168, -3.7038], 13); // Madrid como default

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(mapInstance);

  // Obtener ubicación del usuario
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((position) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;

      // Centrar mapa en ubicación actual
      mapInstance.setView([lat, lng], 15);

      // Agregar marcador
      addMapMarker(lat, lng);
    });
  }

  // Evento al hacer click en el mapa
  mapInstance.on('click', (e) => {
    addMapMarker(e.latlng.lat, e.latlng.lng);
  });
}

// Agregar marcador en el mapa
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

  marker.bindPopup(`<b>Reporte aquí</b><br>Lat: ${lat.toFixed(4)}<br>Lng: ${lng.toFixed(4)}`).openPopup();

  // Actualizar inputs
  document.getElementById('latitud').value = lat.toFixed(6);
  document.getElementById('longitud').value = lng.toFixed(6);
}

// Manejar carga de fotos
function handlePhotosUpload(e) {
  const files = e.target.files;
  const preview = document.getElementById('photoPreview');

  if (files.length > 5) {
    showError('Máximo 5 fotos permitidas');
    return;
  }

  uploadedPhotos.length = 0;
  preview.textContent = '';

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  Array.from(files).forEach((file, index) => {
    // Validar tipo y tamaño (5MB) en el cliente antes de subir
    if (!allowedTypes.includes(file.type)) {
      showError(`La foto ${index + 1} no es una imagen permitida (JPEG, PNG, WebP o GIF)`);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showError(`La foto ${index + 1} excede 5MB`);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      uploadedPhotos.push({
        file: file,
        dataUrl: event.target.result
      });

      renderPhotoPreview();
    };
    reader.onerror = () => showError(`No se pudo leer la foto ${index + 1}`);
    reader.readAsDataURL(file);
  });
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
    button.appendChild(icon);

    button.addEventListener('click', () => removePhoto(index));

    photoItem.appendChild(img);
    photoItem.appendChild(button);
    preview.appendChild(photoItem);
  });
}

// Eliminar foto
function removePhoto(index) {
  uploadedPhotos.splice(index, 1);
  const input = document.getElementById('fotos');
  if (input) input.value = '';
  renderPhotoPreview();
}

// Actualizar resumen
function updateReview() {
  const titulo = document.getElementById('titulo').value;
  const tipo = document.getElementById('tipo').value;
  const descripcion = document.getElementById('descripcion').value;
  const gravedad = document.querySelector('input[name="gravedad"]:checked').value;
  const ubicacion = document.getElementById('ubicacion').value;
  const latitud = document.getElementById('latitud').value;
  const longitud = document.getElementById('longitud').value;

  document.getElementById('review-titulo').textContent = titulo;
  document.getElementById('review-tipo').textContent = document.getElementById('tipo').options[document.getElementById('tipo').selectedIndex].text;
  document.getElementById('review-descripcion').textContent = descripcion;
  
  const gravedadText = {
    'leve': '🟢 Leve',
    'medio': '🟡 Moderado',
    'critico': '🔴 Crítico'
  };
  document.getElementById('review-gravedad').textContent = gravedadText[gravedad];
  document.getElementById('review-ubicacion').textContent = ubicacion;
  document.getElementById('review-coords').textContent = `${latitud}, ${longitud}`;

  // Mostrar fotos en review
  const reviewPhotos = document.getElementById('review-fotos');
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

// Enviar reporte
async function submitReport() {
  const titulo = document.getElementById('titulo').value;
  const tipo = document.getElementById('tipo').value;
  const descripcion = document.getElementById('descripcion').value;
  const gravedad = document.querySelector('input[name="gravedad"]:checked').value;
  const ubicacion = document.getElementById('ubicacion').value;
  const latitud = parseFloat(document.getElementById('latitud').value);
  const longitud = parseFloat(document.getElementById('longitud').value);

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
    uploadedPhotos.forEach((photo, index) => {
      formData.append(`fotos`, photo.file);
    });

    // Obtener UID del usuario autenticado
    const uid = localStorage.getItem('userUID') || 'anonimo';
    formData.append('uid', uid);

    // Enviar a la API con el token de sesión
    const response = await fetch(`${API_BASE_URL}/reportes`, {
      method: 'POST',
      headers: { ...authHeaders() },
      body: formData
    });

    if (response.status === 401) {
      handleUnauthorized();
      showError('Tu sesión expiró. Volvé a iniciar sesión para enviar el reporte.');
      return;
    }

    if (response.ok) {
      await response.json();
      showSuccess('¡Reporte enviado exitosamente!');
      
      // Limpiar formulario
      document.getElementById('reportForm').reset();
      uploadedPhotos.length = 0;
      renderPhotoPreview();
      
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
      showError(error.error || 'Error al enviar el reporte');
    }
  } catch (error) {
    showError('Error: ' + error.message);
  }
}

// Mostrar error
function showError(message) {
  const errorDiv = document.getElementById('errorMessage');
  const errorText = document.getElementById('errorText');
  errorText.textContent = message;
  errorDiv.style.display = 'block';
  setTimeout(() => {
    errorDiv.style.display = 'none';
  }, 5000);
}

// Mostrar éxito
function showSuccess(message) {
  const successDiv = document.getElementById('successMessage');
  successDiv.style.display = 'block';
  setTimeout(() => {
    successDiv.style.display = 'none';
  }, 5000);
}

// Logout se define en auth.js