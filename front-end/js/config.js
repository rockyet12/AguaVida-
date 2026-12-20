// Configuración global del frontend.
// En producción el frontend se sirve desde el mismo backend, así que la API
// queda en el mismo origen (/api). En desarrollo local con el servidor
// estático en :3000 apuntamos al backend en :5000.
// Para usar otro backend, definí window.AGUAVIDA_API_URL antes de cargar este script.
(function () {
  const isLocalDev =
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port === '3000';

  const defaultApiBase = isLocalDev
    ? 'http://localhost:5000/api'
    : `${window.location.origin}/api`;

  window.AGUAVIDA_CONFIG = {
    API_BASE_URL: window.AGUAVIDA_API_URL || defaultApiBase
  };
})();
