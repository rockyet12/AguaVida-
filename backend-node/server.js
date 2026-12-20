import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

import {
  ALLOWED_IMAGE_TYPES,
  SESSION_TOKEN_PREFIX,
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
  resolveAllowedOrigins,
  safeImageFilename,
  securityHeaders,
  staticFileGuard,
  toPublicReporte,
  trustProxySetting,
  uploadedFilesFromReporte,
  validateLogin,
  validateProfileUpdate,
  validateRegistration,
  validateReportCreate,
  validateReportUpdate,
  validateUploadedImages,
  verifySessionToken
} from './security.js';

dotenv.config();

// Inicializar Firebase Admin
initializeApp();
const db = getFirestore();
const auth = getAuth();

// Falla temprano en producción si falta SESSION_SECRET (en dev avisa y usa uno efímero).
getSessionSecret();

const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY;

async function verifyFirebasePassword(email, password) {
  if (!FIREBASE_API_KEY) {
    throw httpError(503, 'El inicio de sesión no está disponible en este momento.');
  }

  let response;
  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: false })
      }
    );
  } catch (error) {
    console.error('❌ Error de red validando credenciales:', error.message);
    throw httpError(503, 'No se pudo validar el inicio de sesión. Intentá de nuevo.');
  }

  if (!response.ok) return null;

  const data = await response.json();
  return data.localId || null;
}

// Configurar __dirname para ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Crear aplicación Express
const app = express();
const PORT = process.env.PORT || 5000;

app.disable('x-powered-by');
app.set('trust proxy', trustProxySetting());

// Crear carpeta de uploads si no existe
const uploadsDir = path.join(__dirname, '../front-end/assets/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
const frontendDir = path.join(__dirname, '../front-end');

// Configurar almacenamiento de multer (nombre generado por el servidor)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const safeName = safeImageFilename(file.mimetype);
    if (!safeName) return cb(httpError(400, 'Solo se permiten imágenes (JPEG, PNG, WebP o GIF).'));
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB máximo por foto
    files: 5, // máximo 5 fotos por reporte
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

// Middleware de seguridad global (aplica a estáticos y API)
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));
app.use(staticFileGuard);
app.use(
  express.static(frontendDir, {
    dotfiles: 'deny',
    index: 'index.html',
    fallthrough: true
  })
);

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

// Autenticación: acepta token de sesión propio o Firebase ID token.
const requireAuth = createRequireAuth(async (token) => {
  if (token.startsWith(`${SESSION_TOKEN_PREFIX}.`)) {
    const session = verifySessionToken(token);
    if (!session) return null;
    return makeAuthUser(session.uid);
  }
  const decoded = await auth.verifyIdToken(token);
  return makeAuthUser(decoded.uid, { admin: decoded.admin === true });
});

// Rutas de Autenticación
app.post(
  '/api/auth/register',
  registerLimiter,
  asyncHandler(async (req, res) => {
    const parsed = validateRegistration(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);
    const { email, password, nombre, telefono } = parsed.value;

    let userRecord;
    try {
      userRecord = await auth.createUser({ email, password, displayName: nombre });
    } catch (error) {
      if (
        error?.code === 'auth/email-already-exists' ||
        error?.code === 'auth/invalid-email' ||
        error?.code === 'auth/weak-password'
      ) {
        console.error('❌ Registro rechazado:', error.code);
        throw httpError(
          400,
          'No se pudo completar el registro. Revisá los datos o iniciá sesión si ya tenés cuenta.'
        );
      }
      throw error;
    }

    await db.collection('usuarios').doc(userRecord.uid).set({
      uid: userRecord.uid,
      email,
      nombre,
      telefono: telefono || '',
      createdAt: new Date().toISOString(),
      updated: new Date().toISOString(),
      reportesCount: 0
    });

    const session = issueSessionToken(userRecord.uid);
    console.log(`✅ Usuario creado (UID: ${userRecord.uid})`);

    res.status(201).json({
      message: 'Usuario registrado exitosamente',
      uid: userRecord.uid,
      token: session.token,
      expiresIn: session.expiresIn,
      user: {
        uid: userRecord.uid,
        email,
        nombre
      }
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

    // Validar credenciales contra Firebase Auth
    const verifiedUid = await verifyFirebasePassword(email, password);
    if (!verifiedUid) {
      throw httpError(401, 'Usuario o contraseña incorrectos.');
    }

    // Buscar perfil en Firestore (primero por UID, que es el id del documento)
    let userData = null;
    const directDoc = await db.collection('usuarios').doc(verifiedUid).get();
    if (directDoc.exists) {
      userData = directDoc.data();
    } else {
      const userSnapshot = await db
        .collection('usuarios')
        .where('email', '==', email)
        .limit(1)
        .get();
      if (!userSnapshot.empty) userData = userSnapshot.docs[0].data();
    }

    if (!userData) {
      throw httpError(401, 'Usuario o contraseña incorrectos.');
    }

    const uid = userData.uid || verifiedUid;
    const session = issueSessionToken(uid);

    console.log(`✅ Login exitoso (UID: ${uid})`);

    res.json({
      message: 'Login exitoso',
      uid,
      token: session.token,
      expiresIn: session.expiresIn,
      user: {
        uid,
        email: userData.email,
        nombre: userData.nombre,
        telefono: userData.telefono || ''
      }
    });
  })
);

// Rutas de Reportes
app.get(
  '/api/reportes',
  asyncHandler(async (req, res) => {
    const reportesSnapshot = await db.collection('reportes').orderBy('fecha', 'desc').get();
    const reportes = reportesSnapshot.docs.map((doc) => toPublicReporte(doc.id, doc.data()));
    res.json(reportes);
  })
);

// Obtener reportes por usuario (solo el propio usuario o un admin)
app.get(
  '/api/reportes/usuario/:uid',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { uid } = req.params;
    if (!isValidId(uid)) throw httpError(400, 'Identificador de usuario no válido.');
    if (!canAccessUserData(req.auth, uid)) {
      throw httpError(403, 'No tenés permiso para ver los reportes de otro usuario.');
    }

    const reportesSnapshot = await db
      .collection('reportes')
      .where('uid', '==', uid)
      .orderBy('fecha', 'desc')
      .get();

    res.json(reportesSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
  })
);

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

      const { titulo, descripcion, ubicacion, lat, lng, tipo, gravedad } = parsed.value;
      const uid = req.auth.uid;
      const publicBase = cleanString(process.env.PUBLIC_BASE_URL, 200).replace(/\/+$/, '');

      const fotos = files.map((file) => {
        const relativePath = `/assets/uploads/${file.filename}`;
        return {
          filename: file.filename,
          path: relativePath,
          url: publicBase ? `${publicBase}${relativePath}` : relativePath,
          size: file.size,
          mimetype: file.mimetype,
          uploadedAt: new Date().toISOString()
        };
      });

      const nuevoReporte = {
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

      // Guardar en Firestore
      const docRef = await db.collection('reportes').add(nuevoReporte);

      // Actualizar contador de reportes del usuario (no bloquea la creación)
      try {
        await db.collection('usuarios').doc(uid).update({
          reportesCount: FieldValue.increment(1),
          ultimoReporte: new Date().toISOString()
        });
      } catch (error) {
        console.warn('⚠️ No se pudo actualizar el contador de reportes:', error.message);
      }

      console.log(`✅ Reporte creado (ID: ${docRef.id}) por usuario ${uid}`);

      res.status(201).json({
        message: 'Reporte creado exitosamente',
        id: docRef.id,
        reporte: {
          ...nuevoReporte,
          id: docRef.id
        }
      });
    } catch (error) {
      // Si algo falla después de subir fotos, no dejamos archivos huérfanos.
      await removeUploadedFiles(files, { uploadsDir });
      throw error;
    }
  })
);

app.get(
  '/api/reportes/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) throw httpError(400, 'Identificador no válido.');

    const doc = await db.collection('reportes').doc(id).get();
    if (!doc.exists) {
      throw httpError(404, 'Reporte no encontrado.');
    }

    res.json(toPublicReporte(doc.id, doc.data()));
  })
);

app.put(
  '/api/reportes/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) throw httpError(400, 'Identificador no válido.');

    const docRef = db.collection('reportes').doc(id);
    const doc = await docRef.get();
    if (!doc.exists) {
      throw httpError(404, 'Reporte no encontrado.');
    }
    if (!canAccessUserData(req.auth, doc.data()?.uid)) {
      throw httpError(403, 'No tenés permiso para modificar este reporte.');
    }

    const parsed = validateReportUpdate(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);

    const updateData = {
      ...parsed.updates,
      actualizado: new Date().toISOString()
    };

    await docRef.update(updateData);

    console.log(`✅ Reporte actualizado: ${id}`);
    res.json({
      message: 'Reporte actualizado exitosamente',
      id,
      updates: updateData
    });
  })
);

app.delete(
  '/api/reportes/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) throw httpError(400, 'Identificador no válido.');

    const docRef = db.collection('reportes').doc(id);
    const doc = await docRef.get();
    if (!doc.exists) {
      throw httpError(404, 'Reporte no encontrado.');
    }
    const data = doc.data();
    if (!canAccessUserData(req.auth, data?.uid)) {
      throw httpError(403, 'No tenés permiso para eliminar este reporte.');
    }

    await docRef.delete();

    // Limpiar fotos asociadas (solo dentro de uploadsDir)
    await removeUploadedFiles(uploadedFilesFromReporte(data?.fotos, uploadsDir), { uploadsDir });

    console.log(`🗑️  Reporte eliminado: ${id}`);
    res.json({ message: 'Reporte eliminado exitosamente' });
  })
);

// Rutas de Usuarios (solo el propio usuario o un admin)
app.get(
  '/api/usuarios/:uid',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { uid } = req.params;
    if (!isValidId(uid)) throw httpError(400, 'Identificador de usuario no válido.');
    if (!canAccessUserData(req.auth, uid)) {
      throw httpError(403, 'No tenés permiso para ver otro perfil.');
    }

    const doc = await db.collection('usuarios').doc(uid).get();
    if (!doc.exists) {
      throw httpError(404, 'Usuario no encontrado.');
    }

    res.json({ id: doc.id, ...doc.data() });
  })
);

app.put(
  '/api/usuarios/:uid',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { uid } = req.params;
    if (!isValidId(uid)) throw httpError(400, 'Identificador de usuario no válido.');
    if (!canAccessUserData(req.auth, uid)) {
      throw httpError(403, 'No tenés permiso para modificar otro perfil.');
    }

    const parsed = validateProfileUpdate(req.body);
    if (!parsed.ok) throw httpError(400, parsed.error);

    const updateData = {
      ...parsed.updates,
      updated: new Date().toISOString()
    };

    await db.collection('usuarios').doc(uid).update(updateData);

    console.log(`✅ Perfil actualizado: ${uid}`);
    res.json({
      message: 'Perfil actualizado exitosamente',
      uid,
      updates: updateData
    });
  })
);

// Ruta de salud (sin datos sensibles)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'API funcionando correctamente ✅',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// 404 y manejo de errores global (sin stack ni secretos)
app.use(notFoundHandler);
app.use(errorHandler);

// Iniciar servidor
const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  app.listen(PORT, () => {
    console.log('');
    console.log('╔════════════════════════════════════════════════════════════════╗');
    console.log('║           🌊 AGUA VIDA - BACKEND INICIADO EXITOSAMENTE         ║');
    console.log('╚════════════════════════════════════════════════════════════════╝');
    console.log('');
    console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
    console.log(`🔒 Entorno: ${isProduction() ? 'producción' : 'desarrollo'}`);
    console.log(
      `🌐 Orígenes CORS permitidos: ${
        resolveAllowedOrigins().length > 0 ? resolveAllowedOrigins().join(', ') : 'solo mismo origen'
      }`
    );
    console.log('');
    console.log('📊 ENDPOINTS DISPONIBLES:');
    console.log('');
    console.log('  🔐 AUTENTICACIÓN:');
    console.log('    - POST   /api/auth/register      → Registrar usuario');
    console.log('    - POST   /api/auth/login         → Iniciar sesión');
    console.log('');
    console.log('  📝 REPORTES:');
    console.log('    - GET    /api/reportes           → Obtener todos los reportes (público)');
    console.log('    - GET    /api/reportes/:id       → Obtener reporte específico (público)');
    console.log('    - POST   /api/reportes           → Crear reporte (requiere sesión)');
    console.log('    - PUT    /api/reportes/:id       → Actualizar reporte propio (requiere sesión)');
    console.log('    - DELETE /api/reportes/:id       → Eliminar reporte propio (requiere sesión)');
    console.log('    - GET    /api/reportes/usuario/:uid → Reportes propios (requiere sesión)');
    console.log('');
    console.log('  👤 USUARIOS:');
    console.log('    - GET    /api/usuarios/:uid      → Obtener perfil propio (requiere sesión)');
    console.log('    - PUT    /api/usuarios/:uid      → Actualizar perfil propio (requiere sesión)');
    console.log('');
    console.log('  💚 SERVIDOR:');
    console.log('    - GET    /api/health             → Verificar estado del servidor');
    console.log('');
    console.log('📸 ALMACENAMIENTO:');
    console.log('    - Fotos guardadas en: /front-end/assets/uploads/');
    console.log('    - Max fotos por reporte: 5');
    console.log('    - Max tamaño de archivo: 5MB');
    console.log('    - Tipos permitidos: ' + Object.keys(ALLOWED_IMAGE_TYPES).join(', '));
    console.log('');
    console.log('🗄️  BASE DE DATOS:');
    console.log('    - Colecciones: usuarios, reportes');
    console.log('    - Storage: Firebase Firestore');
    console.log('    - Auth: Firebase Authentication');
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('');
  });
}

export default app;
