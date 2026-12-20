import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import app from '../server-test.js';
import {
  SESSION_TOKEN_PREFIX,
  detectImageType,
  getSessionSecret,
  issueSessionToken,
  safeImageFilename,
  validateLogin,
  validateProfileUpdate,
  validateRegistration,
  validateReportCreate,
  validateReportUpdate,
  verifySessionToken
} from '../security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, '../../front-end/assets/uploads');

const unique = Date.now();
const email = `test${unique}@example.com`;
const password = 'Password123!';
let uid;
let reporteId;
let token;

let server;
let rootUrl;
let baseUrl;

// PNG 1x1 válido (magic bytes reales)
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXQAAAAASUVORK5CYII=',
  'base64'
);

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  rootUrl = `http://localhost:${server.address().port}`;
  baseUrl = `${rootUrl}/api`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

function request(pathname, options = {}) {
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const isRawString = typeof options.body === 'string';
  const headers = {
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {})
  };
  if (token && options.auth !== false && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  let body;
  if (options.body !== undefined) {
    body = isForm || isRawString ? options.body : JSON.stringify(options.body);
  }
  return fetch(`${baseUrl}${pathname}`, {
    method: options.method,
    headers,
    body
  });
}

function reporteForm(overrides = {}) {
  const form = new FormData();
  form.append('titulo', overrides.titulo || 'Fuga en la vía pública');
  form.append('tipo', overrides.tipo || 'fuga');
  form.append('descripcion', overrides.descripcion || 'Agua saliendo con presión en la acera.');
  form.append('gravedad', overrides.gravedad || 'critico');
  form.append('ubicacion', overrides.ubicacion || 'Calle Prueba 123');
  form.append('lat', overrides.lat || '40.4168');
  form.append('lng', overrides.lng || '-3.7038');
  if (overrides.uid) form.append('uid', overrides.uid);
  return form;
}

test('GET /health responde con estado de la API', async () => {
  const res = await request('/health', { auth: false });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.match(body.status, /API funcionando/);
  assert.match(body.modo, /PRUEBA LOCAL/);
});

test('registro rechaza contraseña corta', async () => {
  const res = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: { email: `corta${unique}@example.com`, password: '123', nombre: 'Test' }
  });
  assert.equal(res.status, 400);
});

test('registro crea usuario sin exponer la contraseña', async () => {
  const res = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: { email, password, nombre: 'Usuario Prueba', telefono: '+34 600 000 000' }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.uid);
  assert.equal(body.user.passwordHash, undefined);
  assert.equal(typeof body.token, 'string');
  assert.ok(body.token.startsWith(`${SESSION_TOKEN_PREFIX}.`));
  uid = body.uid;
  token = body.token;
});

test('registro rechaza email duplicado', async () => {
  const res = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: { email, password, nombre: 'Otro' }
  });
  assert.equal(res.status, 400);
});

test('login rechaza contraseña incorrecta', async () => {
  const res = await request('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password: 'incorrecta123' }
  });
  assert.equal(res.status, 401);
});

test('login acepta la contraseña correcta', async () => {
  const res = await request('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.uid, uid);
  assert.equal(body.user.passwordHash, undefined);
  assert.ok(body.token);
  token = body.token;
});

test('crear reporte y consultarlo', async () => {
  const res = await request('/reportes', {
    method: 'POST',
    body: {
      titulo: 'Fuga en la plaza',
      tipo: 'fuga',
      descripcion: 'Se ve agua saliendo con presión desde la acera.',
      gravedad: 'critico',
      ubicacion: 'Plaza Central',
      lat: '40.4168',
      lng: '-3.7038',
      uid
    }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.id);
  assert.equal(body.reporte.uid, uid);
  reporteId = body.id;

  const listado = await (await request('/reportes')).json();
  assert.ok(listado.some((r) => r.id === reporteId));
  assert.equal(listado.find((r) => r.id === reporteId).uid, undefined);

  const detalle = await request(`/reportes/${reporteId}`);
  assert.equal(detalle.status, 200);

  const porUsuario = await (await request(`/reportes/usuario/${uid}`)).json();
  assert.ok(porUsuario.some((r) => r.id === reporteId));
});

test('actualizar reporte solo modifica campos permitidos', async () => {
  const res = await request(`/reportes/${reporteId}`, {
    method: 'PUT',
    body: { titulo: 'Fuga urgente', estado: 'en-progreso', uid: 'otro-usuario' }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.reporte.titulo, 'Fuga urgente');
  assert.equal(body.reporte.estado, 'en-progreso');
  assert.equal(body.reporte.uid, uid);
});

test('perfil de usuario no expone datos sensibles', async () => {
  const perfil = await (await request(`/usuarios/${uid}`)).json();
  assert.equal(perfil.passwordHash, undefined);

  const res = await request(`/usuarios/${uid}`, {
    method: 'PUT',
    body: { nombre: 'Nombre Actualizado', passwordHash: 'inyectado' }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.user.nombre, 'Nombre Actualizado');
  assert.equal(body.user.passwordHash, undefined);

  const login = await request('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password }
  });
  assert.equal(login.status, 200);
});

test('GET /stats no expone hashes de contraseña', async () => {
  // /api/stats es una ruta de diagnóstico: exige sesión y UID administrador.
  process.env.ADMIN_UIDS = uid;
  try {
    const res = await request('/stats');
    const texto = await res.text();
    assert.equal(res.status, 200);
    assert.ok(!texto.includes('passwordHash'));
  } finally {
    delete process.env.ADMIN_UIDS;
  }
});

test('eliminar reporte devuelve 404 al consultarlo después', async () => {
  const deleteRes = await request(`/reportes/${reporteId}`, { method: 'DELETE' });
  assert.equal(deleteRes.status, 200);

  const getRes = await request(`/reportes/${reporteId}`);
  assert.equal(getRes.status, 404);
});

/* ===================== Pruebas de seguridad agregadas ==================== */

test('headers de seguridad en API y estáticos', async () => {
  const apiRes = await request('/health', { auth: false });
  assert.equal(apiRes.status, 200);
  assert.equal(apiRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(apiRes.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(apiRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(apiRes.headers.get('permissions-policy') || '', /geolocation=\(self\)/);
  assert.match(apiRes.headers.get('permissions-policy') || '', /microphone=\(\)/);
  assert.equal(apiRes.headers.get('cache-control'), 'no-store');
  assert.equal(apiRes.headers.get('x-powered-by'), null);

  const csp = apiRes.headers.get('content-security-policy') || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'self'/);
  // Los scripts deben venir solo de 'self' y CDNs conocidos (sin unsafe-inline).
  const scriptSrc = csp.split(';').find((part) => part.trim().startsWith('script-src')) || '';
  assert.match(scriptSrc, /'self'/);
  assert.ok(!scriptSrc.includes("'unsafe-inline'"));
  assert.ok(!scriptSrc.includes("'unsafe-eval'"));

  const pageRes = await fetch(`${rootUrl}/index.html`);
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(pageRes.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(pageRes.headers.get('content-security-policy') || '', /default-src 'self'/);
});

test('no se sirven archivos internos del proyecto', async () => {
  for (const pathname of ['/package.json', '/server.js', '/.env', '/backend-node/server.js']) {
    const res = await fetch(`${rootUrl}${pathname}`);
    assert.equal(res.status, 404, `${pathname} no debería servirse`);
  }
});

test('CORS no permite orígenes arbitrarios', async () => {
  const evil = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'https://evil.example' }
  });
  assert.equal(evil.status, 200);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);

  const local = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'http://localhost:3000' }
  });
  assert.equal(local.headers.get('access-control-allow-origin'), 'http://localhost:3000');
});

test('body JSON excesivo o inválido se rechaza sin filtrar internos', async () => {
  const gigante = JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(150 * 1024) });
  const tooLarge = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: gigante
  });
  assert.equal(tooLarge.status, 413);
  const tooLargeBody = await tooLarge.json();
  assert.ok(tooLargeBody.error);
  assert.ok(!/stack|node_modules|entity\.too\.large/i.test(JSON.stringify(tooLargeBody)));

  const invalid = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ no es json'
  });
  assert.equal(invalid.status, 400);
  const invalidBody = await invalid.json();
  assert.ok(invalidBody.error);
  assert.ok(!/at |stack|SyntaxError/i.test(JSON.stringify(invalidBody)));
});

test('endpoints protegidos exigen sesión válida', async () => {
  const sinToken = await request('/usuarios/' + uid, { auth: false });
  assert.equal(sinToken.status, 401);

  const sinTokenPut = await request('/usuarios/' + uid, {
    method: 'PUT',
    auth: false,
    body: { nombre: 'No autorizado' }
  });
  assert.equal(sinTokenPut.status, 401);

  const sinTokenReporte = await request('/reportes', {
    method: 'POST',
    auth: false,
    body: { titulo: 'Sin sesión', descripcion: 'x', ubicacion: 'x', lat: 1, lng: 1 }
  });
  assert.equal(sinTokenReporte.status, 401);

  const sinTokenDelete = await request('/reportes/reporte_inexistente', {
    method: 'DELETE',
    auth: false
  });
  assert.equal(sinTokenDelete.status, 401);

  const manipulado = `${token.slice(0, -3)}aaa`;
  const conTokenMalo = await request('/usuarios/' + uid, {
    auth: false,
    headers: { Authorization: `Bearer ${manipulado}` }
  });
  assert.equal(conTokenMalo.status, 401);
});

test('tokens de sesión: firma, expiración y formato', () => {
  const issued = issueSessionToken(uid);
  assert.equal(verifySessionToken(issued.token).uid, uid);
  assert.equal(verifySessionToken('av1.invalido.firma'), null);
  assert.equal(verifySessionToken('no-es-un-token'), null);

  const payload = Buffer.from(
    JSON.stringify({ sub: uid, iat: 1, exp: 1, typ: 'session' })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${SESSION_TOKEN_PREFIX}.${payload}`)
    .digest('base64url');
  assert.equal(verifySessionToken(`${SESSION_TOKEN_PREFIX}.${payload}.${signature}`), null);
});

test('un usuario no puede ver ni modificar datos de otro', async () => {
  const emailOtro = `otro${unique}@example.com`;
  const otroRegistro = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: { email: emailOtro, password, nombre: 'Otro Usuario' }
  });
  assert.equal(otroRegistro.status, 200);
  const otroLogin = await request('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email: emailOtro, password }
  });
  const otroData = await otroLogin.json();
  assert.ok(otroData.token);

  // El usuario original crea un reporte
  const creadoRes = await request('/reportes', {
    method: 'POST',
    body: reporteForm({ titulo: 'Reporte privado del dueño' })
  });
  const creado = await creadoRes.json();
  assert.equal(creadoRes.status, 200);
  assert.ok(creado.id);

  const authOtro = { Authorization: `Bearer ${otroData.token}` };

  const putAjeno = await request(`/reportes/${creado.id}`, {
    method: 'PUT',
    auth: false,
    headers: authOtro,
    body: { titulo: 'Intento de edición ajena' }
  });
  assert.equal(putAjeno.status, 403);

  const deleteAjeno = await request(`/reportes/${creado.id}`, {
    method: 'DELETE',
    auth: false,
    headers: authOtro
  });
  assert.equal(deleteAjeno.status, 403);

  const reportesAjenos = await request(`/reportes/usuario/${uid}`, {
    auth: false,
    headers: authOtro
  });
  assert.equal(reportesAjenos.status, 403);

  const perfilAjeno = await request(`/usuarios/${uid}`, { auth: false, headers: authOtro });
  assert.equal(perfilAjeno.status, 403);

  const putPerfilAjeno = await request(`/usuarios/${uid}`, {
    method: 'PUT',
    auth: false,
    headers: authOtro,
    body: { nombre: 'Hackeado' }
  });
  assert.equal(putPerfilAjeno.status, 403);

  // El reporte sigue intacto y el dueño puede borrarlo
  const detalle = await (await request(`/reportes/${creado.id}`)).json();
  assert.equal(detalle.titulo, 'Reporte privado del dueño');

  const deleteDueno = await request(`/reportes/${creado.id}`, { method: 'DELETE' });
  assert.equal(deleteDueno.status, 200);
});

test('uploads: rechaza archivos falsos, traversal e tipos no permitidos', async () => {
  // Archivo con MIME de imagen pero contenido que no es imagen
  const falsa = reporteForm();
  falsa.append('fotos', new Blob(['esto no es una imagen'], { type: 'image/jpeg' }), 'falsa.jpg');
  const resFalsa = await request('/reportes', { method: 'POST', body: falsa });
  assert.equal(resFalsa.status, 400);
  const bodyFalsa = await resFalsa.json();
  assert.ok(bodyFalsa.error);
  assert.ok(!/uploads|ENOENT|\/home\//i.test(JSON.stringify(bodyFalsa)));

  // Tipo no permitido
  const tipoMalo = reporteForm();
  tipoMalo.append('fotos', new Blob(['<script>alert(1)</script>'], { type: 'text/plain' }), 'x.txt');
  const resTipo = await request('/reportes', { method: 'POST', body: tipoMalo });
  assert.equal(resTipo.status, 400);

  // Imagen válida con nombre original malicioso: el servidor genera nombre seguro
  const valida = reporteForm({ titulo: 'Reporte con foto válida' });
  valida.append('fotos', new Blob([tinyPng], { type: 'image/png' }), '../../evil.png');
  const resValida = await request('/reportes', { method: 'POST', body: valida });
  const bodyValida = await resValida.json();
  assert.equal(resValida.status, 200);
  assert.ok(bodyValida.id);

  const foto = bodyValida.reporte.fotos[0];
  assert.match(foto.filename, /^\d+-[a-f0-9]{16}\.png$/);
  assert.equal(foto.filename.includes('..'), false);
  assert.equal(foto.filename.includes('/'), false);
  assert.equal(foto.path, `/assets/uploads/${foto.filename}`);
  const savedPath = path.join(uploadsDir, foto.filename);
  assert.ok(fs.existsSync(savedPath));
  assert.equal(path.dirname(path.resolve(savedPath)), path.resolve(uploadsDir));

  // Al borrar el reporte también se borra la foto
  const del = await request(`/reportes/${bodyValida.id}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.equal(fs.existsSync(savedPath), false);
});

test('login limita intentos repetidos por IP y email', async () => {
  const rateEmail = `rate${unique}@example.com`;
  let last;
  for (let i = 0; i < 11; i += 1) {
    last = await request('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email: rateEmail, password: 'incorrecta123' }
    });
  }
  assert.equal(last.status, 429);
  assert.ok(last.headers.get('retry-after'));
  const body = await last.json();
  assert.ok(body.error);
  assert.ok(!/stack|at /i.test(JSON.stringify(body)));
});

test('validación de payloads y helpers de seguridad', () => {
  assert.equal(validateRegistration({ email: 'mal', password: '12345678', nombre: 'Ana' }).ok, false);
  assert.equal(validateRegistration({ email: 'ana@example.com', password: '123', nombre: 'Ana' }).ok, false);
  assert.equal(
    validateRegistration({ email: 'ana@example.com', password: '12345678', nombre: 'Ana' }).ok,
    true
  );

  assert.equal(validateLogin({ email: 'ana@example.com' }).ok, false);
  assert.equal(validateLogin({ email: 'ana@example.com', password: 'x' }).ok, true);

  assert.equal(
    validateReportCreate({ titulo: 'Fuga', descripcion: 'Detalle', ubicacion: 'Calle', lat: 200, lng: 0 }).ok,
    false
  );
  assert.equal(
    validateReportCreate({ titulo: 'Fuga', descripcion: 'Detalle', ubicacion: 'Calle', lat: 40, lng: -3 }).ok,
    true
  );

  assert.equal(validateReportUpdate({ uid: 'otro', passwordHash: 'x' }).updates.uid, undefined);
  assert.equal(validateReportUpdate({ estado: 'en-progreso' }).updates.estado, 'en-progreso');
  assert.equal(validateReportUpdate({ estado: '<script>' }).ok, false);
  assert.equal(validateReportUpdate({ gravedad: 'rara' }).ok, false);

  assert.equal(validateProfileUpdate({ nombre: 'Ana', passwordHash: 'x' }).updates.passwordHash, undefined);
  assert.equal(validateProfileUpdate({ email: 'otro@example.com' }).updates.email, undefined);

  assert.equal(safeImageFilename('image/png').endsWith('.png'), true);
  assert.equal(safeImageFilename('text/html'), null);
  assert.equal(detectImageType(tinyPng), 'image/png');
  assert.equal(detectImageType(Buffer.from('GIF89a prueba')), 'image/gif');
  assert.equal(detectImageType(Buffer.from('no es imagen')), null);
});

test('páginas legales se sirven, enlazan entre sí y no usan scripts inline', async () => {
  for (const page of ['privacidad.html', 'terminos.html', 'cookies.html']) {
    const res = await fetch(`${rootUrl}/${page}`);
    assert.equal(res.status, 200, `${page} debería existir`);
    const html = await res.text();
    assert.match(html, /<html lang="es">/);
    assert.match(html, /Agua Vida/);
    assert.ok(html.includes('privacidad.html'), `${page} enlaza privacidad`);
    assert.ok(html.includes('terminos.html'), `${page} enlaza términos`);
    assert.ok(html.includes('cookies.html'), `${page} enlaza cookies`);
    assert.ok(!/<script(?![^>]*\bsrc=)/i.test(html), `${page} no tiene scripts inline`);
  }
});

test('páginas existentes enlazan las páginas legales y no tienen handlers inline', async () => {
  const pages = [
    'index.html',
    'home.html',
    'login.html',
    'register.html',
    'mapa.html',
    'reportar.html',
    'perfil.html'
  ];
  for (const page of pages) {
    const res = await fetch(`${rootUrl}/${page}`);
    assert.equal(res.status, 200, `${page} debería servirse`);
    const html = await res.text();
    assert.ok(html.includes('privacidad.html'), `${page} enlaza privacidad`);
    assert.ok(html.includes('terminos.html'), `${page} enlaza términos`);
    assert.ok(html.includes('cookies.html'), `${page} enlaza cookies`);
    assert.ok(
      !/\son(?:click|change|submit|load|error)\s*=/i.test(html),
      `${page} no debería tener handlers inline (CSP sin unsafe-inline)`
    );
    assert.ok(
      !/<script(?![^>]*\bsrc=)/i.test(html),
      `${page} no debería tener <script> inline`
    );
  }
});
