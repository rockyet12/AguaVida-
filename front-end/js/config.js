// Configuración global del frontend.
// Para usar otro backend (por ejemplo el servidor de pruebas en el puerto 5001),
// definí window.AGUAVIDA_API_URL antes de cargar este script.
window.AGUAVIDA_CONFIG = {
  API_BASE_URL: window.AGUAVIDA_API_URL || 'http://localhost:5000/api'
};
