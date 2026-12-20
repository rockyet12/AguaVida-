// Dashboard: bienvenida y contador de reportes
document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;

  const user = getCurrentUser();
  const bienvenida = document.getElementById('bienvenida');
  if (bienvenida) {
    bienvenida.textContent = `Hola, ${user.nombre || user.email}`;
  }

  contarReportes();
});

async function contarReportes() {
  try {
    const reportes = await obtenerReportes();
    const total = document.getElementById('totalReportes');
    if (total) total.textContent = reportes.length;
  } catch (error) {
    console.error('Error al contar reportes:', error);
  }
}
