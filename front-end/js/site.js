// Ajustes progresivos del sitio: canonical/Open Graph absolutos y año del footer.
// No usa handlers inline (compatible con la CSP sin unsafe-inline).
(function () {
  const config = window.AGUAVIDA_CONFIG || {};
  const base = String(config.SITE_URL || '').replace(/\/+$/, '');

  function absolutize(value) {
    if (!base || typeof value !== 'string' || !value.startsWith('/')) return value;
    return `${base}${value}`;
  }

  document.querySelectorAll('link[rel="canonical"]').forEach((link) => {
    const href = absolutize(link.getAttribute('href'));
    if (href) link.setAttribute('href', href);
  });

  document.querySelectorAll('meta[property="og:url"]').forEach((meta) => {
    const content = absolutize(meta.getAttribute('content'));
    if (content) meta.setAttribute('content', content);
  });

  document.querySelectorAll('[data-current-year]').forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });
})();
