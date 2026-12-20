const DEFAULT_CENTER = [40.4168, -3.7038];
const GRAVEDAD_COLORS = {
  critico: '#dc3545',
  medio: '#ffc107',
  leve: '#0dcaf0'
};

let map;
let markersLayer;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function initMap() {
  map = L.map('map').setView(DEFAULT_CENTER, 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);
  markersLayer = L.layerGroup().addTo(map);
}

function colorForGravedad(gravedad) {
  return GRAVEDAD_COLORS[gravedad] || '#6c757d';
}

function resolveFotoUrl(foto) {
  if (!foto) return null;
  // Preferimos la ruta relativa (/assets/uploads/...) para que las fotos se
  // sirvan desde el mismo origen y la CSP no bloquee URLs antiguas con host fijo.
  const candidate =
    typeof foto.path === 'string' && foto.path.startsWith('/')
      ? foto.path
      : typeof foto.url === 'string'
        ? foto.url
        : '';
  if (!candidate) return null;
  try {
    const url = new URL(candidate, window.AGUAVIDA_CONFIG.API_BASE_URL);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
  } catch {
    return null;
  }
}

function buildPopup(reporte) {
  const color = colorForGravedad(reporte.gravedad);
  const foto = Array.isArray(reporte.fotos) && reporte.fotos.length > 0
    ? resolveFotoUrl(reporte.fotos[0])
    : null;

  let html = `
    <div class="reporte-popup">
      <strong>${escapeHtml(reporte.titulo || 'Reporte')}</strong><br>
      <span class="badge" style="background:${color};color:${reporte.gravedad === 'medio' ? '#000' : '#fff'}">
        ${escapeHtml(reporte.gravedad || 'sin gravedad')}
      </span>
      <p class="mb-1 mt-2">${escapeHtml(reporte.descripcion || '')}</p>
  `;
  if (reporte.ubicacion) {
    html += `<small>${escapeHtml(reporte.ubicacion)}</small><br>`;
  }
  if (reporte.fecha) {
    html += `<small>${escapeHtml(new Date(reporte.fecha).toLocaleString())}</small>`;
  }
  if (foto) {
    html += `<br><img src="${escapeHtml(foto)}" alt="Foto del reporte" style="max-width:200px;border-radius:6px;margin-top:6px">`;
  }
  html += '</div>';
  return html;
}

function renderReportes(reportes) {
  markersLayer.clearLayers();

  const bounds = [];
  reportes.forEach(reporte => {
    const lat = Number(reporte.lat);
    const lng = Number(reporte.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const marker = L.circleMarker([lat, lng], {
      radius: 9,
      color: colorForGravedad(reporte.gravedad),
      fillColor: colorForGravedad(reporte.gravedad),
      fillOpacity: 0.85,
      weight: 2
    });
    marker.bindPopup(buildPopup(reporte), { maxWidth: 260 });
    marker.addTo(markersLayer);
    bounds.push([lat, lng]);
  });

  document.getElementById('reportCount').textContent = reportes.length;
  if (bounds.length > 0) {
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }
}

async function cargarReportes() {
  const errorBox = document.getElementById('mapError');
  try {
    const reportes = await obtenerReportes();
    renderReportes(reportes);
    errorBox.style.display = 'none';
  } catch (error) {
    console.error('Error cargando reportes:', error);
    errorBox.textContent = 'No se pudieron cargar los reportes. ¿Está activo el backend?';
    errorBox.style.display = 'block';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  cargarReportes();

  document.getElementById('btnRefresh').addEventListener('click', cargarReportes);
  document.getElementById('btnCenter').addEventListener('click', () => {
    if (!navigator.geolocation) {
      map.setView(DEFAULT_CENTER, 12);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      position => map.setView([position.coords.latitude, position.coords.longitude], 15),
      () => map.setView(DEFAULT_CENTER, 12)
    );
  });

  const logoutLink = document.getElementById('navLogout');
  if (!isLoggedIn() && logoutLink) {
    logoutLink.textContent = 'Iniciar sesión';
    logoutLink.href = '/login.html';
  }
});
