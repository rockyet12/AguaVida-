// Botón para borrar los datos de sesión guardados en el navegador (página de cookies)
document.addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('clearLocalData');
  const status = document.getElementById('clearLocalStatus');
  if (!button) return;

  button.addEventListener('click', () => {
    ['userUID', 'userEmail', 'userName', 'userToken'].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
    if (status) {
      status.textContent = 'Listo: borramos los datos de sesión guardados en este navegador.';
    }
  });
});
