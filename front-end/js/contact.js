// Canal de contacto configurable (front-end/js/config.js -> contactEmail / supportEmail).
// Si no hay un correo real configurado, se muestra un texto honesto de "próximamente".
(function () {
  const config = window.AGUAVIDA_CONFIG || {};
  const email = String(config.contactEmail || config.supportEmail || '').trim();
  const FALLBACK = 'El canal de contacto se habilitará próximamente.';

  function appendContactMessage(container) {
    container.textContent = '';
    if (!email) {
      container.textContent = FALLBACK;
      return;
    }
    const link = document.createElement('a');
    link.href = `mailto:${email}`;
    link.textContent = email;
    container.append('Escribinos a ', link, '.');
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-contact-channel]').forEach((element) => {
      appendContactMessage(element);
    });
  });
})();
