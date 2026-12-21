// Configuración global del frontend.
// En producción el frontend se sirve desde el mismo backend, así que la API
// queda en el mismo origen (/api). En desarrollo local con el servidor
// estático en :3000 apuntamos al backend en :5000.
// Para usar otro backend, definí window.AGUAVIDA_API_URL antes de cargar este script.
(function () {
  const host = window.location.hostname;
  const isLocalDev = (host === 'localhost' || host === '127.0.0.1') && window.location.port === '3000';

  const defaultApiBase = isLocalDev
    ? 'http://localhost:5000/api'
    : `${window.location.origin}/api`;

  const defaultSiteUrl = /^https?:$/.test(window.location.protocol) ? window.location.origin : '';

  window.AGUAVIDA_CONFIG = {
    API_BASE_URL: window.AGUAVIDA_API_URL || defaultApiBase,

    // URL pública del sitio (para canonical y Open Graph). Podés definir
    // window.AGUAVIDA_SITE_URL = 'https://tu-dominio' antes de cargar este script.
    SITE_URL: String(window.AGUAVIDA_SITE_URL || defaultSiteUrl || '').replace(/\/+$/, ''),

    // Canales de contacto. Si quedan vacíos, la interfaz muestra "próximamente"
    // en lugar de un correo de ejemplo. Completalos con un correo real antes de publicar.
    contactEmail: String(window.AGUAVIDA_CONTACT_EMAIL || '').trim(),
    supportEmail: String(window.AGUAVIDA_SUPPORT_EMAIL || '').trim(),

    // Centro inicial de los mapas cuando el usuario no comparte su ubicación
    // (Buenos Aires, CABA). Se puede cambiar acá sin tocar mapa.js ni reportar.js.
    defaultMapCenter: { lat: -34.6037, lng: -58.3816, label: 'Buenos Aires (CABA)' },
    defaultMapZoom: 13
  };
})();
