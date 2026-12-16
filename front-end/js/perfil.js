document.addEventListener('DOMContentLoaded', async () => {
  if (!requireLogin()) return;

  const user = getCurrentUser();

  document.getElementById('nombreUsuario').textContent = user.nombre || 'Usuario Agua Vida';
  document.getElementById('emailUsuario').textContent = user.email || '';

  try {
    const perfil = await obtenerPerfil(user.uid);
    document.getElementById('nombreUsuario').textContent = perfil.nombre || user.nombre || 'Usuario Agua Vida';
    document.getElementById('emailUsuario').textContent = perfil.email || user.email || '';
    document.getElementById('telefonoUsuario').textContent = perfil.telefono || '';
  } catch (error) {
    console.error('Error al cargar el perfil:', error);
  }

  try {
    const reportes = await obtenerReportesUsuario(user.uid);
    document.getElementById('misReportes').textContent = reportes.length;
  } catch (error) {
    console.error('Error al cargar los reportes del usuario:', error);
  }
});
