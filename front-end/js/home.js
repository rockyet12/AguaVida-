// Dashboard: bienvenida y contador de reportes públicos
document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;

  const user = getCurrentUser();
  const bienvenida = document.getElementById('bienvenida');
  if (bienvenida) {
    bienvenida.textContent = `Hola, ${user.nombre || user.email}`;
  }

  const retryButton = document.getElementById('btnReintentar');
  if (retryButton) retryButton.addEventListener('click', contarReportes);

  contarReportes();
});

async function contarReportes() {
  const total = document.getElementById('totalReportes');
  const status = document.getElementById('reportesStatus');
  const retryButton = document.getElementById('btnReintentar');

  if (total) total.textContent = '…';
  if (status) {
    status.className = 'text-white-50 small mt-2';
    status.textContent = 'Cargando el total de reportes públicos…';
  }
  if (retryButton) retryButton.classList.add('d-none');

  try {
    const reportes = await obtenerReportes();
    if (!Array.isArray(reportes)) throw new Error('Respuesta inesperada del servicio');
    if (total) total.textContent = String(reportes.length);
    if (status) status.textContent = 'Total de reportes públicos de la comunidad.';
  } catch (error) {
    console.error('Error al contar reportes:', error);
    if (total) total.textContent = '—';
    if (status) {
      status.textContent = 'No pudimos cargar el total de reportes. Revisá tu conexión e intentá de nuevo.';
    }
    if (retryButton) retryButton.classList.remove('d-none');
  }
}
