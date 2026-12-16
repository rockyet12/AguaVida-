import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../server-test.js';

let server;
let baseUrl;

const unique = Date.now();
const email = `test${unique}@example.com`;
const password = 'Password123!';
let uid;
let reporteId;

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
});

function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
}

test('GET /health responde con estado de la API', async () => {
  const res = await request('/health');
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.match(body.status, /API funcionando/);
  assert.match(body.modo, /PRUEBA LOCAL/);
});

test('registro rechaza contraseña corta', async () => {
  const res = await request('/auth/register', {
    method: 'POST',
    body: { email: `corta${unique}@example.com`, password: '123', nombre: 'Test' }
  });
  assert.equal(res.status, 400);
});

test('registro crea usuario sin exponer la contraseña', async () => {
  const res = await request('/auth/register', {
    method: 'POST',
    body: { email, password, nombre: 'Usuario Prueba', telefono: '+34 600 000 000' }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.uid);
  assert.equal(body.user.passwordHash, undefined);
  uid = body.uid;
});

test('registro rechaza email duplicado', async () => {
  const res = await request('/auth/register', {
    method: 'POST',
    body: { email, password, nombre: 'Otro' }
  });
  assert.equal(res.status, 400);
});

test('login rechaza contraseña incorrecta', async () => {
  const res = await request('/auth/login', {
    method: 'POST',
    body: { email, password: 'incorrecta123' }
  });
  assert.equal(res.status, 401);
});

test('login acepta la contraseña correcta', async () => {
  const res = await request('/auth/login', {
    method: 'POST',
    body: { email, password }
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.uid, uid);
  assert.equal(body.user.passwordHash, undefined);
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
  assert.ok(listado.some(r => r.id === reporteId));

  const detalle = await request(`/reportes/${reporteId}`);
  assert.equal(detalle.status, 200);

  const porUsuario = await (await request(`/reportes/usuario/${uid}`)).json();
  assert.ok(porUsuario.some(r => r.id === reporteId));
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

  const login = await request('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(login.status, 200);
});

test('GET /stats no expone hashes de contraseña', async () => {
  const res = await request('/stats');
  const texto = await res.text();
  assert.equal(res.status, 200);
  assert.ok(!texto.includes('passwordHash'));
});

test('eliminar reporte devuelve 404 al consultarlo después', async () => {
  const deleteRes = await request(`/reportes/${reporteId}`, { method: 'DELETE' });
  assert.equal(deleteRes.status, 200);

  const getRes = await request(`/reportes/${reporteId}`);
  assert.equal(getRes.status, 404);
});
