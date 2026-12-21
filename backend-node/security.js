/**
 * Helpers de seguridad para Agua Vida (Express + Multer + Firebase).
 *
 * Todo es middleware manual con módulos nativos de Node: no agrega
 * dependencias (se evaluó helmet, pero estos headers son pocos y específicos;
 * el CSP necesita conocer los CDNs del frontend, así que se arma a medida).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SESSION_TOKEN_PREFIX = 'av1';

/* ------------------------------- errores ------------------------------- */

/** Error con status HTTP pensado para mostrarse al cliente (mensaje seguro). */
export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/* ------------------------------ entorno -------------------------------- */

export function isProduction(env = process.env) {
  return String(env.NODE_ENV || '').toLowerCase() === 'production';
}

export function trustProxySetting(env = process.env) {
  const raw = String(env.TRUST_PROXY || '').trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

function normalizeOrigin(value) {
  try {
    const url = new URL(String(value).trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.origin;
  } catch {
    return '';
  }
}

/** Orígenes permitidos por CORS. Sin wildcard: lista explícita por env. */
export function resolveAllowedOrigins(env = process.env) {
  const configured = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => normalizeOrigin(item))
    .filter(Boolean);

  if (configured.length > 0) return configured;

  // En desarrollo (o sin NODE_ENV=production) se permiten los puertos locales
  // habituales del proyecto. En producción, sin ALLOWED_ORIGINS, no se habilita
  // CORS cross-origin (mismo origen sigue funcionando).
  if (isProduction(env)) return [];

  return [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5000',
    'http://127.0.0.1:5000',
    'http://localhost:5001',
    'http://127.0.0.1:5001'
  ];
}

export function buildCorsOptions(env = process.env) {
  const allowed = new Set(resolveAllowedOrigins(env));

  return {
    origin(origin, callback) {
      // Sin Origin: curl, health checks, peticiones same-origin sin cabecera.
      if (!origin) return callback(null, true);
      const normalized = normalizeOrigin(origin);
      return callback(null, Boolean(normalized && allowed.has(normalized)));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After'],
    credentials: false,
    maxAge: 600,
    optionsSuccessStatus: 204
  };
}

/* --------------------------- headers de seguridad ----------------------- */

const DEV_API_ORIGINS = [
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'http://localhost:5001',
  'http://127.0.0.1:5001'
];

/**
 * CSP para el frontend vanilla del proyecto: Bootstrap/Font Awesome por CDN,
 * Leaflet por unpkg, iconos de Leaflet por cdnjs, Google Fonts y teselas de
 * OpenStreetMap. No se permite script inline (los scripts viven en /js/*.js).
 */
export function buildContentSecurityPolicy(env = process.env) {
  const devOrigins = isProduction(env) ? [] : DEV_API_ORIGINS;
  const extraConnect = String(env.CSP_CONNECT_SRC || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const extraImg = String(env.CSP_IMG_SRC || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const directives = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'frame-ancestors': ["'self'"],
    'form-action': ["'self'"],
    'script-src': [
      "'self'",
      'https://cdn.jsdelivr.net',
      'https://cdnjs.cloudflare.com',
      'https://unpkg.com'
    ],
    'style-src': [
      "'self'",
      "'unsafe-inline'",
      'https://cdn.jsdelivr.net',
      'https://cdnjs.cloudflare.com',
      'https://unpkg.com',
      'https://fonts.googleapis.com'
    ],
    'font-src': ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
    'img-src': [
      "'self'",
      'data:',
      'blob:',
      'https://*.tile.openstreetmap.org',
      'https://tile.openstreetmap.org',
      'https://cdnjs.cloudflare.com',
      ...devOrigins,
      ...extraImg
    ],
    'connect-src': [
      "'self'",
      'https://identitytoolkit.googleapis.com',
      'https://*.googleapis.com',
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
      ...devOrigins,
      ...extraConnect
    ]
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${[...new Set(values)].join(' ')}`)
    .join('; ');
}

export function applySecurityHeaders(req, res, env = process.env) {
  res.setHeader('Content-Security-Policy', buildContentSecurityPolicy(env));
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

  if (isProduction(env)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Las respuestas de la API no deben quedar en cachés intermedias.
  if (typeof req.path === 'string' && req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

export function securityHeaders(req, res, next) {
  applySecurityHeaders(req, res);
  next();
}

/* ------------------------------ rate limiting --------------------------- */

/**
 * Rate limiter en memoria, ventana fija por clave (IP, IP+email, etc.).
 * Suficiente para una sola instancia; si se escala horizontalmente hay que
 * moverlo a un almacén compartido (Redis, Firestore, etc.).
 */
export function createRateLimiter({
  limit = 10,
  windowMs = 15 * 60 * 1000,
  keyGenerator,
  message = 'Demasiados intentos. Esperá unos minutos antes de volver a intentar.',
  now = () => Date.now()
} = {}) {
  const safeLimit = Math.max(1, Number(limit) || 10);
  const safeWindow = Math.max(1000, Number(windowMs) || 15 * 60 * 1000);
  const hits = new Map();

  function prune(current) {
    for (const [key, entry] of hits) {
      if (current - entry.start >= safeWindow) hits.delete(key);
    }
  }

  function check(rawKey) {
    const current = now();
    const key = String(rawKey ?? 'unknown').slice(0, 200);

    // Evita que el Map crezca sin límite con IPs falsificadas o escaneos.
    if (hits.size > 500) prune(current);

    let entry = hits.get(key);
    if (!entry || current - entry.start >= safeWindow) {
      entry = { start: current, count: 0 };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > safeLimit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(0, safeWindow - (current - entry.start))
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, safeLimit - entry.count),
      retryAfterMs: 0
    };
  }

  function middleware(req, res, next) {
    const key = keyGenerator
      ? keyGenerator(req)
      : req.ip || req.socket?.remoteAddress || 'unknown';
    const result = check(key);

    res.setHeader('RateLimit-Limit', String(safeLimit));
    res.setHeader('RateLimit-Remaining', String(result.remaining));
    res.setHeader(
      'RateLimit-Reset',
      String(Math.ceil((result.retryAfterMs || safeWindow) / 1000))
    );

    if (!result.allowed) {
      const retryAfter = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: message });
    }

    next();
  }

  return Object.assign(middleware, {
    check,
    reset(key) {
      hits.delete(String(key ?? 'unknown').slice(0, 200));
    },
    resetAll() {
      hits.clear();
    },
    prune() {
      prune(now());
    },
    get size() {
      return hits.size;
    }
  });
}

export function rateLimitKey(prefix) {
  return (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    return `${String(ip).slice(0, 100)}|${prefix}`;
  };
}

/* --------------------------- sesión y auth ------------------------------ */

let ephemeralSessionSecret = null;
let warnedEphemeral = false;

/** Secreto HMAC para tokens de sesión. En producción es obligatorio. */
export function getSessionSecret(env = process.env) {
  const provided = String(env.SESSION_SECRET || '').trim();
  if (provided.length >= 32) return provided;

  if (isProduction(env)) {
    throw new Error(
      'SESSION_SECRET es obligatorio en producción y debe tener al menos 32 caracteres.'
    );
  }

  if (!ephemeralSessionSecret) {
    ephemeralSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  if (!warnedEphemeral) {
    warnedEphemeral = true;
    console.warn(
      '⚠️ SESSION_SECRET no configurado (o demasiado corto): usando secreto efímero de desarrollo. Las sesiones se invalidan al reiniciar el servidor.'
    );
  }
  return ephemeralSessionSecret;
}

/**
 * Token de sesión firmado por el backend (HMAC-SHA256) después de validar la
 * contraseña contra Firebase Identity Toolkit. Formato: av1.<payload>.<firma>.
 * El frontend lo guarda en localStorage y lo envía como Bearer.
 */
export function issueSessionToken(uid, { env = process.env, ttlSeconds } = {}) {
  if (typeof uid !== 'string' || !uid) throw new Error('uid requerido');
  const secret = getSessionSecret(env);
  const now = Math.floor(Date.now() / 1000);
  const configuredTtl = Number(env.AUTH_TOKEN_TTL_SECONDS);
  const ttl = Math.max(
    60,
    Number.isFinite(ttlSeconds)
      ? ttlSeconds
      : Number.isFinite(configuredTtl) && configuredTtl > 0
        ? configuredTtl
        : 60 * 60 * 24 * 7
  );

  const payload = Buffer.from(
    JSON.stringify({ sub: uid, iat: now, exp: now + ttl, typ: 'session' })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${SESSION_TOKEN_PREFIX}.${payload}`)
    .digest('base64url');

  return {
    token: `${SESSION_TOKEN_PREFIX}.${payload}.${signature}`,
    expiresIn: ttl,
    expiresAt: new Date((now + ttl) * 1000).toISOString()
  };
}

/** Verifica firma y expiración del token de sesión. Devuelve null si no vale. */
export function verifySessionToken(token, { env = process.env } = {}) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== SESSION_TOKEN_PREFIX) return null;

  const [, payload, signature] = parts;
  let secret;
  try {
    secret = getSessionSecret(env);
  } catch {
    return null;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${SESSION_TOKEN_PREFIX}.${payload}`)
    .digest();
  let provided;
  try {
    provided = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(provided, expected)) return null;

  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!data || data.typ !== 'session' || typeof data.sub !== 'string' || !data.sub) {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (typeof data.exp !== 'number' || data.exp < now) return null;

  return { uid: data.sub, iat: data.iat, exp: data.exp };
}

export function extractBearerToken(req) {
  const header = req?.headers?.authorization ?? req?.headers?.Authorization ?? '';
  if (typeof header !== 'string') return '';
  const match = /^Bearer\s+(.{10,8192})$/i.exec(header.trim());
  return match ? match[1].trim() : '';
}

export function makeAuthUser(uid, { admin = false, env = process.env } = {}) {
  const admins = String(env.ADMIN_UIDS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    uid: String(uid),
    isAdmin: admin === true || admins.includes(String(uid))
  };
}

export function createRequireAuth(verifyToken) {
  if (typeof verifyToken !== 'function') {
    throw new TypeError('createRequireAuth necesita verifyToken');
  }

  return async function requireAuth(req, res, next) {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Tenés que iniciar sesión para realizar esta acción.' });
    }
    try {
      const user = await verifyToken(token);
      if (!user || typeof user.uid !== 'string' || !user.uid) {
        return res.status(401).json({ error: 'Sesión inválida o expirada.' });
      }
      req.auth = user;
      next();
    } catch {
      return res.status(401).json({ error: 'Sesión inválida o expirada.' });
    }
  };
}

/** Un usuario solo puede ver/editar sus propios datos (salvo admins). */
export function canAccessUserData(authUser, ownerUid) {
  if (!authUser || typeof authUser.uid !== 'string') return false;
  if (authUser.isAdmin === true) return true;
  return typeof ownerUid === 'string' && ownerUid.length > 0 && authUser.uid === ownerUid;
}

/* --------------------------- validación de datos ------------------------ */

export const LIMITS = {
  email: 254,
  passwordMin: 8,
  passwordMax: 128,
  nombre: 100,
  telefono: 30,
  titulo: 120,
  descripcion: 2000,
  ubicacion: 200,
  direccion: 200,
  estado: 30,
  tipo: 30,
  id: 128
};

export const TIPOS_REPORTE = [
  'fuga',
  'tubo_roto',
  'sin_agua',
  'agua_sucia',
  'baja_presion',
  'otro',
  'general'
];
export const GRAVEDADES = ['leve', 'medio', 'critico'];

export function cleanString(value, maxLength = 200) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).trim().slice(0, maxLength);
}

export function isValidEmail(email) {
  if (typeof email !== 'string' || email.length === 0 || email.length > LIMITS.email) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidId(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= LIMITS.id &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}

function parseCoordinate(value, min, max) {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return number;
}

export function validateRegistration(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const email = cleanString(input.email, LIMITS.email).toLowerCase();
  const nombre = cleanString(input.nombre, LIMITS.nombre);
  const telefono = cleanString(input.telefono, LIMITS.telefono);
  const password = typeof input.password === 'string' ? input.password : '';

  if (!isValidEmail(email)) return { ok: false, error: 'El email no es válido.' };
  if (nombre.length < 2) return { ok: false, error: 'El nombre debe tener al menos 2 caracteres.' };
  if (password.length < LIMITS.passwordMin) {
    return { ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
  }
  if (password.length > LIMITS.passwordMax) {
    return { ok: false, error: 'La contraseña es demasiado larga.' };
  }
  if (telefono && !/^[0-9+()\-.\s]{5,30}$/.test(telefono)) {
    return { ok: false, error: 'El teléfono no es válido.' };
  }

  return { ok: true, value: { email, nombre, telefono, password } };
}

export function validateLogin(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const email = cleanString(input.email, LIMITS.email).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';

  if (!email || !password) {
    return { ok: false, error: 'Email y contraseña son obligatorios.' };
  }
  if (!isValidEmail(email) || password.length > 1024) {
    return { ok: false, error: 'Usuario o contraseña incorrectos.' };
  }
  return { ok: true, value: { email, password } };
}

export function validateReportCreate(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};

  const titulo = cleanString(input.titulo, LIMITS.titulo);
  const descripcion = cleanString(input.descripcion, LIMITS.descripcion);
  const ubicacion = cleanString(input.ubicacion, LIMITS.ubicacion);
  const lat = parseCoordinate(input.lat, -90, 90);
  const lng = parseCoordinate(input.lng, -180, 180);
  const tipoRaw = cleanString(input.tipo, LIMITS.tipo);
  const gravedadRaw = cleanString(input.gravedad, 20);

  if (titulo.length < 3) {
    return { ok: false, error: 'El título es obligatorio y debe tener al menos 3 caracteres.' };
  }
  if (!descripcion) return { ok: false, error: 'La descripción es obligatoria.' };
  if (!ubicacion) return { ok: false, error: 'La ubicación es obligatoria.' };
  if (lat === null || lng === null) {
    return { ok: false, error: 'Las coordenadas no son válidas.' };
  }

  return {
    ok: true,
    value: {
      titulo,
      descripcion,
      ubicacion,
      lat,
      lng,
      tipo: TIPOS_REPORTE.includes(tipoRaw) ? tipoRaw : 'general',
      gravedad: GRAVEDADES.includes(gravedadRaw) ? gravedadRaw : 'leve'
    }
  };
}

export function validateReportUpdate(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const updates = {};

  if (Object.hasOwn(input, 'titulo')) {
    const titulo = cleanString(input.titulo, LIMITS.titulo);
    if (titulo.length < 3) return { ok: false, error: 'El título no es válido.' };
    updates.titulo = titulo;
  }
  if (Object.hasOwn(input, 'descripcion')) {
    const descripcion = cleanString(input.descripcion, LIMITS.descripcion);
    if (!descripcion) return { ok: false, error: 'La descripción no es válida.' };
    updates.descripcion = descripcion;
  }
  if (Object.hasOwn(input, 'estado')) {
    const estado = cleanString(input.estado, LIMITS.estado);
    if (!/^[a-z0-9][a-z0-9_-]{0,29}$/i.test(estado)) {
      return { ok: false, error: 'El estado no es válido.' };
    }
    updates.estado = estado;
  }
  if (Object.hasOwn(input, 'gravedad')) {
    const gravedad = cleanString(input.gravedad, 20);
    if (!GRAVEDADES.includes(gravedad)) {
      return { ok: false, error: 'La gravedad no es válida.' };
    }
    updates.gravedad = gravedad;
  }
  if (Object.hasOwn(input, 'tipo')) {
    const tipo = cleanString(input.tipo, LIMITS.tipo);
    if (!TIPOS_REPORTE.includes(tipo)) {
      return { ok: false, error: 'El tipo de reporte no es válido.' };
    }
    updates.tipo = tipo;
  }

  return { ok: true, updates };
}

export function validateProfileUpdate(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const updates = {};

  if (Object.hasOwn(input, 'nombre')) {
    const nombre = cleanString(input.nombre, LIMITS.nombre);
    if (nombre.length < 2) return { ok: false, error: 'El nombre no es válido.' };
    updates.nombre = nombre;
  }
  if (Object.hasOwn(input, 'telefono')) {
    const telefono = cleanString(input.telefono, LIMITS.telefono);
    if (telefono && !/^[0-9+()\-.\s]{5,30}$/.test(telefono)) {
      return { ok: false, error: 'El teléfono no es válido.' };
    }
    updates.telefono = telefono;
  }
  if (Object.hasOwn(input, 'direccion')) {
    updates.direccion = cleanString(input.direccion, LIMITS.direccion);
  }

  return { ok: true, updates };
}

/* ----------------------------- uploads ---------------------------------- */

export const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

export function isAllowedImageMime(mimetype) {
  return Object.hasOwn(ALLOWED_IMAGE_TYPES, String(mimetype || '').toLowerCase());
}

/**
 * Nombre seguro generado por el servidor: se ignora el nombre original del
 * cliente (evita path traversal) y la extensión sale del MIME permitido.
 */
export function safeImageFilename(mimetype) {
  const ext = ALLOWED_IMAGE_TYPES[String(mimetype || '').toLowerCase()];
  if (!ext) return null;
  return `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
}

/** Detecta el tipo real por magic bytes (el MIME declarado se puede falsificar). */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 6) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  const ascii = buffer.subarray(0, 12).toString('latin1');
  if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) return 'image/gif';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';

  return null;
}

async function readFileHead(filePath, bytes = 12) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Borra archivos subidos asegurándose de que estén dentro de uploadsDir. */
export async function removeUploadedFiles(files = [], { uploadsDir } = {}) {
  const list = Array.isArray(files) ? files : [];
  const base = uploadsDir ? path.resolve(uploadsDir) : null;

  await Promise.all(
    list.map(async (file) => {
      const target = file?.path;
      if (typeof target !== 'string' || !target) return;
      const resolved = path.resolve(target);
      if (base && path.dirname(resolved) !== base) return;
      try {
        await fs.promises.unlink(resolved);
      } catch {
        /* el archivo ya no existe: nada que limpiar */
      }
    })
  );
}

/** Valida que cada archivo sea realmente una de las imágenes permitidas. */
export async function validateUploadedImages(files = [], { uploadsDir, removeInvalid = true } = {}) {
  const list = Array.isArray(files) ? files : [];

  for (const file of list) {
    const mime = String(file?.mimetype || '').toLowerCase();
    if (!isAllowedImageMime(mime) || typeof file?.path !== 'string') {
      if (removeInvalid) await removeUploadedFiles(list, { uploadsDir });
      return { ok: false, error: 'Solo se permiten imágenes JPEG, PNG, WebP o GIF.' };
    }

    let head = null;
    try {
      head = await readFileHead(file.path);
    } catch {
      head = null;
    }
    const detected = head ? detectImageType(head) : null;
    if (!detected || detected !== mime) {
      if (removeInvalid) await removeUploadedFiles(list, { uploadsDir });
      return { ok: false, error: 'El archivo no es una imagen válida o no coincide con su tipo.' };
    }
  }

  return { ok: true };
}

/** Archivos de foto de un reporte, resueltos de forma segura dentro de uploadsDir. */
export function uploadedFilesFromReporte(fotos, uploadsDir) {
  if (!Array.isArray(fotos) || !uploadsDir) return [];
  const base = path.resolve(uploadsDir);
  return fotos
    .map((foto) => {
      const name = path.basename(String(foto?.filename || ''));
      if (!name || name === '.' || name === '..') return null;
      const resolved = path.resolve(base, name);
      if (path.dirname(resolved) !== base) return null;
      return { path: resolved };
    })
    .filter(Boolean);
}

/* ------------------------- respuestas de error -------------------------- */

const BLOCKED_STATIC_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'backend-node',
  'test',
  'server.js',
  'package.json',
  'package-lock.json'
]);

/** Evita servir dependencias, configuración o código fuera del frontend público. */
export function staticFileGuard(req, res, next) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(req.path || '/'));
  } catch {
    return res.status(400).type('text/plain').send('Solicitud inválida.');
  }
  const segments = decoded
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.toLowerCase());
  const blocked = segments.some(
    (segment) =>
      BLOCKED_STATIC_SEGMENTS.has(segment) ||
      segment.startsWith('.env') ||
      segment.startsWith('.')
  );
  if (blocked) {
    return res.status(404).type('text/plain').send('Página no encontrada.');
  }
  next();
}

export function toPublicReporte(id, data) {
  if (!data || typeof data !== 'object') return { id };
  // El uid del autor no hace falta para pintar el mapa público.
  const { uid, ...rest } = data;
  return { id, ...rest };
}

function multerPublicMessage(code) {
  switch (code) {
    case 'LIMIT_FILE_SIZE':
      return 'La imagen supera el límite de 5 MB.';
    case 'LIMIT_FILE_COUNT':
    case 'LIMIT_UNEXPECTED_FILE':
      return 'Cantidad de archivos no permitida (máximo 5 fotos en el campo "fotos").';
    case 'LIMIT_PART_COUNT':
    case 'LIMIT_FIELD_COUNT':
    case 'LIMIT_FIELD_KEY':
    case 'LIMIT_FIELD_VALUE':
      return 'La solicitud de carga es demasiado grande o tiene campos no permitidos.';
    default:
      return 'No se pudo procesar la carga de archivos.';
  }
}

export function notFoundHandler(req, res) {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Ruta no encontrada.' });
  }
  return res.status(404).type('text/plain').send('Página no encontrada.');
}

/** Error handler final: nunca devuelve stack, rutas ni mensajes internos. */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const wantsJson = req.path.startsWith('/api/');
  let status =
    Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  let message;

  if (err?.name === 'MulterError') {
    status = 400;
    message = multerPublicMessage(err.code);
  } else if (err?.type === 'entity.too.large' || status === 413) {
    status = 413;
    message = 'La solicitud es demasiado grande.';
  } else if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    status = 400;
    message = 'El cuerpo de la solicitud no es JSON válido.';
  } else if (err?.expose && status < 500) {
    message = err.message;
  } else {
    if (status >= 500) {
      console.error('❌ Error interno:', err?.stack || err?.message || err);
    } else if (!isProduction()) {
      console.warn('⚠️ Error de solicitud:', err?.message || err);
    }
    message = status >= 500 ? 'Error del servidor.' : 'Solicitud inválida.';
  }

  if (wantsJson) {
    return res.status(status).json({ error: message });
  }
  return res.status(status).type('text/plain').send(message);
}
