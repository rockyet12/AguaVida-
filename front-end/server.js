import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Cabeceras de seguridad equivalentes a las del backend para el servidor
// estático de desarrollo/preview (sin scripts inline; estilos inline permitidos
// por los atributos style del HTML/Bootstrap).
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org https://cdnjs.cloudflare.com http://localhost:5000 http://127.0.0.1:5000 http://localhost:5001 http://127.0.0.1:5001",
  "connect-src 'self' http://localhost:5000 http://127.0.0.1:5000 http://localhost:5001 http://127.0.0.1:5001 https://identitytoolkit.googleapis.com https://*.googleapis.com https://fonts.googleapis.com https://fonts.gstatic.com"
].join('; ');

app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), fullscreen=(self)'
  );
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
});

const BLOCKED = new Set([
  'node_modules',
  '.git',
  'server.js',
  'package.json',
  'package-lock.json'
]);

// No exponer código ni configuración del proyecto como archivos estáticos.
app.use((req, res, next) => {
  let decoded;
  try {
    decoded = decodeURIComponent(String(req.path || '/'));
  } catch {
    return res.status(400).type('text/plain').send('Solicitud inválida.');
  }
  const blocked = decoded
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.toLowerCase())
    .some((segment) => BLOCKED.has(segment) || segment.startsWith('.'));
  if (blocked) {
    return res.status(404).type('text/plain').send('Página no encontrada.');
  }
  next();
});

// Servir archivos estáticos
app.use(express.static(__dirname, { dotfiles: 'deny', index: 'index.html' }));

// Rutas de las páginas (incluye las páginas legales)
const pages = {
  '/': 'index.html',
  '/home': 'home.html',
  '/login': 'login.html',
  '/register': 'register.html',
  '/mapa': 'mapa.html',
  '/reportar': 'reportar.html',
  '/perfil': 'perfil.html',
  '/privacidad': 'privacidad.html',
  '/terminos': 'terminos.html',
  '/cookies': 'cookies.html'
};

for (const [route, file] of Object.entries(pages)) {
  app.get(route, (req, res) => res.sendFile(path.join(__dirname, file)));
}

app.use((req, res) => {
  res.status(404).type('text/plain').send('Página no encontrada.');
});

app.listen(PORT, () => {
  console.log(`\n🌊 Frontend ejecutándose en http://localhost:${PORT}\n`);
  console.log('Páginas disponibles:');
  console.log(`  - http://localhost:${PORT}/            (Index)`);
  console.log(`  - http://localhost:${PORT}/home        (Home)`);
  console.log(`  - http://localhost:${PORT}/login       (Login)`);
  console.log(`  - http://localhost:${PORT}/register    (Registro)`);
  console.log(`  - http://localhost:${PORT}/mapa        (Mapa)`);
  console.log(`  - http://localhost:${PORT}/reportar    (Reportar)`);
  console.log(`  - http://localhost:${PORT}/perfil      (Perfil)`);
  console.log(`  - http://localhost:${PORT}/privacidad  (Política de privacidad)`);
  console.log(`  - http://localhost:${PORT}/terminos    (Términos y condiciones)`);
  console.log(`  - http://localhost:${PORT}/cookies     (Política de cookies)\n`);
});
