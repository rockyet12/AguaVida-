/**
 * 🧪 SERVIDOR DE PRUEBA LOCAL - SIN DEPENDENCIA DE FIREBASE
 * Este servidor prueba el almacenamiento de datos sin necesidad de credenciales de Firebase.
 * Comparte los middleware de seguridad de security.js con server.js.
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname } from 'path';

import {
  asyncHandler,
  buildCorsOptions,
  canAccessUserData,
  cleanString,
  createRateLimiter,
  createRequireAuth,
  errorHandler,
  getSessionSecret,
  httpError,
  isAllowedImageMime,
  isProduction,
  isValidId,
  issueSessionToken,
  makeAuthUser,
  notFoundHandler,
  rateLimitKey,
  removeUploadedFiles,
  safeImageFilename,
  securityHeaders,
  staticFileGuard,
  toPublicReporte,
  trustProxySetting,
  validateLogin,
  validateProfileUpdate,
  validateRegistration,
  validateReportCreate,
  validateReportUpdate,
  validateUploadedImages,
  verifySessionToken
} from './security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001; // Puerto diferente para no conflictuar

app.disable('x-powered-by');
app.set('trust proxy', trustProxySetting());
getSessionSecret();

// ✅ Middleware de seguridad (estáticos + API)
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// 📁 Crear carpeta de uploads si no existe
const uploadsDir = path.join(__dirname, '../front-end/assets/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log('✅ Carpeta /assets/uploads/ creada');
}

const frontendDir = path.join(__dirname, '../front-end');

// 📸 Configurar Multer para upload de fotos (nombre seguro generado por servidor)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const filename = safeImageFilename(file.mimetype);
    if (!filename) return cb(httpError(400, 'Solo se permiten imágenes (JPEG, PNG, WebP o GIF).'));
    cb(null, filename);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 5,
    fields: 20,
    fieldSize: 10 * 1024,
    fieldNameSize: 50,
    parts: 30
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
    if (!isAllowedImageMime(file.mimetype)) {
      return cb(httpError(400, 'Solo se permiten imágenes (JPEG, PNG, WebP o GIF).'));
    }
    if (ext && !allowedExts.includes(ext)) {
      return cb(httpError(400, 'La extensión del archivo no es una imagen permitida.'));
    }
    cb(null, true);
  }
});

// 🗄️ Almacenamiento en memoria (simula base de datos)
const database = {
  usuarios: {},
  reportes: []
};

// 🔐 Hashing de contraseñas con scrypt (sin dependencias externas)
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function publicUser(user) {
  if (!user) return user;
  const { passwordHash, ...rest } = user;
  return rest;
}

function findUserByEmail(email) {
  return database.usuarios[email] || null;
}

function findUserByUid(uid) {
  const email = Object.keys(database.usuarios).find(
    (item) => database.usuarios[item].uid === uid
  );
  return email ? database.usuarios[email] : null;
}

console.log('\n╔════════════════════════════════════════════════════════════════╗');
console.log('║     🧪 SERVIDOR DE PRUEBA - AGUA VIDA (LOCAL, SIN FIREBASE)    ║');
console.log('╚════════════════════════════════════════════════════════════════╝\n');

// Rate limiting básico en memoria (login por IP+email e IP sola, registro y upload por IP)
const loginIpLimiter = createRateLimiter({
  limit: 50,
  windowMs: 15 * 60 * 1000,
  message: 'Demasiados intentos de inicio de sesión desde esta conexión. Probá más tarde.',
  keyGenerator: rateLimitKey('login-ip')
});
const loginLimiter = createRateLimiter({
  limit: 10,
  windowMs: 15 * 60 * 1000,
  message: 'Demasiados intentos de inicio de sesión. Intentá de nuevo en unos minutos.',
  keyGenerator: (req) =>
    `${rateLimitKey('login')(req)}|${cleanString(req.body?.email, 254).toLowerCase()}`
});
const registerLimiter = createRateLimiter({
  limit: 10,
  windowMs: 60 * 60 * 1000,
  message: 'Demasiadas cuentas creadas desde esta conexión. Probá más tarde.',
  keyGenerator: rateLimitKey('register')
});
const reportLimiter = createRateLimiter({
  limit: 30,
  windowMs: 60 * 60 * 1000,
  message: 'Demasiados reportes enviados desde esta conexión. Probá más tarde.',
  keyGenerator: rateLimitKey('report')
});

// Autenticación por token de sesión firmado (sin Firebase en modo prueba)
const requireAuth = createRequireAuth(async (token) => {
  const session = verifySessionToken(token);
  if (!session) return null;
  return makeAuthUser(session.uid);
});

// ========== RUTAS DE AUTENTICACIÓN ==========

app.post(
  '/api/auth/register',
  registerLimiter,
  asyncHandler(async (req, res) => {
    const parsed = validateRegistration(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);
    const { email, password, nombre, telefono } = parsed.value;

    if (database.usuarios[email]) {
      throw httpError(400, 'No se pudo completar el registro con esos datos.');
    }

    const uid = `user_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    database.usuarios[email] = {
      uid,
      email,
      nombre,
      telefono: telefono || '',
      createdAt: new Date().toISOString(),
      reportesCount: 0,
      passwordHash: hashPassword(password)
    };

    const session = issueSessionToken(uid);
    console.log(`✅ Usuario registrado: ${email} (UID: ${uid})`);

    res.json({
      message: 'Usuario registrado exitosamente',
      uid,
      token: session.token,
      expiresIn: session.expiresIn,
      user: publicUser(database.usuarios[email])
    });
  })
);

app.post(
  '/api/auth/login',
  loginIpLimiter,
  loginLimiter,
  asyncHandler(async (req, res) => {
    const parsed = validateLogin(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);
    const { email, password } = parsed.value;

    const user = findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw httpError(401, 'Usuario o contraseña incorrectos.');
    }

    const session = issueSessionToken(user.uid);
    console.log(`✅ Login exitoso para: ${email}`);

    res.json({
      message: 'Login exitoso',
      uid: user.uid,
      token: session.token,
      expiresIn: session.expiresIn,
      user: publicUser(user)
    });
  })
);

// ========== RUTAS DE REPORTES ==========

app.post(
  '/api/reportes',
  reportLimiter,
  requireAuth,
  upload.array('fotos', 5),
  asyncHandler(async (req, res) => {
    const files = Array.isArray(req.files) ? req.files : [];

    try {
      const parsed = validateReportCreate(req.body);
      if (!parsed.ok) throw httpError(400, parsed.error);

      const imageCheck = await validateUploadedImages(files, { uploadsDir });
      if (!imageCheck.ok) throw httpError(400, imageCheck.error);

      const { titulo, tipo, descripcion, gravedad, ubicacion, lat, lng } = parsed.value;
      const uid = req.auth.uid;

      const fotos = files.map((file) => {
        const relativePath = `/assets/uploads/${file.filename}`;
        return {
          filename: file.filename,
          path: relativePath,
          url: relativePath,
          size: file.size,
          mimetype: file.mimetype,
          uploadedAt: new Date().toISOString()
        };
      });

      const reporte = {
        id: `report_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        titulo,
        tipo,
        descripcion,
        gravedad,
        ubicacion,
        lat,
        lng,
        uid,
        fotos,
        fotosCount: fotos.length,
        fecha: new Date().toISOString(),
        estado: 'pendiente',
        respuestas: 0,
        megustasCount: 0
      };

      database.reportes.push(reporte);

      const user = findUserByUid(uid);
      if (user) user.reportesCount = (user.reportesCount || 0) + 1;

      console.log(`✅ Reporte creado: "${titulo}" (${fotos.length} fotos) por usuario ${uid}`);

      res.json({
        message: 'Reporte creado exitosamente',
        id: reporte.id,
        reporte
      });
    } catch (error) {
      await removeUploadedFiles(files, { uploadsDir });
      throw error;
    }
  })
);

app.get(
  '/api/reportes',
  asyncHandler(async (req, res) => {
    const reportes = database.reportes.map((reporte) =>
      toPublicReporte(reporte.id, reporte)
    );
    console.log(`📊 Se obtuvieron ${reportes.length} reportes`);
    res.json(reportes);
  })
);

app.get(
  '/api/reportes/usuario/:uid',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { uid } = req.params;
    if (!isValidId(uid)) throw httpError(400, 'Identificador de usuario no válido.');
    if (!canAccessUserData(req.auth, uid)) {
      throw httpError(403, 'No tenés permiso para ver los reportes de otro usuario.');
    }

    const reportesUsuario = database.reportes.filter((reporte) => reporte.uid === uid);
    console.log(`📊 Usuario ${uid} tiene ${reportesUsuario.length} reportes`);
    res.json(reportesUsuario);
  })
);

app.get(
  '/api/reportes/:id',
  asyncHandler(async (req, res) => {
    const reporte = database.reportes.find((item) => item.id === req.params.id);
    if (!reporte) {
      throw httpError(404, 'Reporte no encontrado.');
    }
    res.json(toPublicReporte(reporte.id, reporte));
  })
);

app.put(
  '/api/reportes/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const reporte = database.reportes.find((item) => item.id === req.params.id);
    if (!reporte) {
      throw httpError(404, 'Reporte no encontrado.');
    }
    if (!canAccessUserData(req.auth, reporte.uid)) {
      throw httpError(403, 'No tenés permiso para modificar este reporte.');
    }

    const parsed = validateReportUpdate(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);

    for (const [campo, valor] of Object.entries(parsed.updates)) {
      reporte[campo] = valor;
    }
    reporte.actualizado = new Date().toISOString();
    console.log(`✅ Reporte actualizado: ${reporte.id}`);

    res.json({ message: 'Reporte actualizado', reporte });
  })
);

app.delete(
  '/api/reportes/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const index = database.reportes.findIndex((item) => item.id === req.params.id);
    if (index === -1) {
      throw httpError(404, 'Reporte no encontrado.');
    }

    const reporte = database.reportes[index];
    if (!canAccessUserData(req.auth, reporte.uid)) {
      throw httpError(403, 'No tenés permiso para eliminar este reporte.');
    }

    const reporteEliminado = database.reportes.splice(index, 1)[0];
    await removeUploadedFiles(
      (reporteEliminado.fotos || []).map((foto) => ({
        path: path.join(uploadsDir, path.basename(String(foto.filename || '')))
      })),
      { uploadsDir }
    );
    console.log(`✅ Reporte eliminado: ${reporteEliminado.id}`);

    res.json({ message: 'Reporte eliminado', reporte: reporteEliminado });
  })
);

// ========== RUTAS DE USUARIOS ==========

app.get(
  '/api/usuarios/:uid',
  requireAuth,
  asyncHandler(async (req, res) => {
    const uid = req.params.uid;
    if (!isValidId(uid)) throw httpError(400, 'Identificador de usuario no válido.');
    if (!canAccessUserData(req.auth, uid)) {
      throw httpError(403, 'No tenés permiso para ver otro perfil.');
    }

    const user = findUserByUid(uid);
    if (!user) {
      throw httpError(404, 'Usuario no encontrado.');
    }
    res.json(publicUser(user));
  })
);

app.put(
  '/api/usuarios/:uid',
  requireAuth,
  asyncHandler(async (req, res) => {
    const uid = req.params.uid;
    if (!isValidId(uid)) throw httpError(400, 'Identificador de usuario no válido.');
    if (!canAccessUserData(req.auth, uid)) {
      throw httpError(403, 'No tenés permiso para modificar otro perfil.');
    }

    const user = findUserByUid(uid);
    if (!user) {
      throw httpError(404, 'Usuario no encontrado.');
    }

    const parsed = validateProfileUpdate(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);

    for (const [campo, valor] of Object.entries(parsed.updates)) {
      user[campo] = valor;
    }
    user.updated = new Date().toISOString();
    console.log(`✅ Usuario actualizado: ${uid}`);

    res.json({ message: 'Usuario actualizado', user: publicUser(user) });
  })
);

// ========== RUTAS DE SALUD ==========

app.get('/api/health', (req, res) => {
  const stats = {
    status: 'API funcionando correctamente ✅',
    modo: '🧪 PRUEBA LOCAL (sin Firebase)',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    usuarios: Object.keys(database.usuarios).length,
    reportes: database.reportes.length,
    fotosAlmacenadas: database.reportes.reduce((acc, r) => acc + r.fotos.length, 0),
    db: {
      usuarios: Object.keys(database.usuarios).length,
      reportes: database.reportes.length
    }
  };
  res.json(stats);
});

// Ruta de diagnóstico: solo en desarrollo/pruebas y con sesión iniciada.
app.get(
  '/api/stats',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (isProduction()) throw httpError(404, 'Ruta no encontrada.');
    if (!req.auth.isAdmin) {
      throw httpError(403, 'No tenés permiso para ver estas estadísticas.');
    }
    res.json({
      usuarios: Object.fromEntries(
        Object.entries(database.usuarios).map(([email, user]) => [email, publicUser(user)])
      ),
      reportes: database.reportes,
      totalFotos: database.reportes.reduce((acc, r) => acc + r.fotos.length, 0),
      fotosDir: {
        path: uploadsDir,
        exists: fs.existsSync(uploadsDir),
        files: fs.readdirSync(uploadsDir).length
      }
    });
  })
);

// Archivos estáticos del frontend (incluye /assets y las páginas legales)
app.use(staticFileGuard);
app.use(
  express.static(frontendDir, {
    dotfiles: 'deny',
    index: 'index.html',
    fallthrough: true
  })
);

// ========== MANEJO DE ERRORES ==========

app.use(notFoundHandler);
app.use(errorHandler);

// ========== INICIAR SERVIDOR ==========

const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  app.listen(PORT, () => {
    console.log(`\n🚀 Servidor de prueba corriendo en http://localhost:${PORT}`);
    console.log(`📍 API Base URL: http://localhost:${PORT}/api`);
    console.log(`📁 Carpeta de uploads: ${uploadsDir}`);
    console.log(`\n📊 Estadísticas disponibles en: http://localhost:${PORT}/api/stats\n`);
    console.log('✅ Este servidor usa almacenamiento en memoria (para pruebas)');
    console.log('✅ Las fotos se guardan en: /front-end/assets/uploads/\n');
  });
}

export default app;
