# Agua Vida - Backend Node.js

Backend simplificado para la aplicación Agua Vida usando **Node.js + Express + Firebase**.

## Características

- ✅ Autenticación con Firebase Auth
- ✅ Gestión de reportes (CRUD)
- ✅ Gestión de perfiles de usuario
- ✅ CORS restrictivo configurable por `ALLOWED_ORIGINS` (sin wildcard)
- ✅ Cabeceras de seguridad (CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy)
- ✅ Rate limiting en memoria para login, registro y carga de reportes
- ✅ Validación de body JSON, de entradas y de uploads (MIME/extensión/magic bytes, nombre generado, límites de tamaño)
- ✅ Tokens de sesión firmados (HMAC) y verificación de Firebase ID tokens
- ✅ Autorización por propietario en reportes y perfiles (sin IDOR)
- ✅ API REST documentada

## Requisitos

- Node.js 16+
- npm o yarn
- Credenciales de Firebase

## Instalación

```bash
cd backend-node
npm install
```

## Configuración

Crea un archivo `.env` en la raíz del proyecto (ver `.env.example`):

```env
FIREBASE_PROJECT_ID=tu_project_id
FIREBASE_PRIVATE_KEY=tu_private_key
FIREBASE_CLIENT_EMAIL=tu_client_email
FIREBASE_API_KEY=tu_web_api_key
PORT=5000
NODE_ENV=development

# Obligatorio en producción (mínimo 32 caracteres)
SESSION_SECRET=una-cadena-aleatoria-larga
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5000
TRUST_PROXY=0
```

Obtén estas credenciales de:
1. Firebase Console → Proyecto → Configuración → Cuentas de servicio
2. Descarga el archivo JSON y copia los valores

## Ejecutar

```bash
# Desarrollo (con auto-reload)
npm run dev

# Producción
npm start

# Servidor de pruebas local (sin Firebase, puerto 5001)
npm run start:test
```

El servidor estará disponible en `http://localhost:5000`

## Pruebas

```bash
cd backend-node
npm test
```

Los tests usan `server-test.js` (no requieren Firebase ni red) y el script de npm fija
`NODE_ENV=test`. Cubren autenticación, autorización/IDOR, cabeceras, CORS, límites de body,
rate limiting, validación de uploads, tokens de sesión y páginas legales.

## Seguridad

- `SESSION_SECRET`: en producción es obligatorio (la app no arranca sin él). En desarrollo se
  usa un secreto efímero y las sesiones se invalidan al reiniciar.
- Los tokens de sesión (`av1.<payload>.<firma>`) los emite el backend tras validar la contraseña
  contra Firebase Identity Toolkit. También se acepta un Firebase ID token (`Authorization: Bearer`).
- `POST/PUT/DELETE /api/reportes` y `GET/PUT /api/usuarios/:uid` requieren sesión; solo el dueño
  del recurso (o un UID listado en `ADMIN_UIDS`, o con claim `admin`) puede acceder.
- Los archivos subidos se validan por MIME, extensión y magic bytes; el nombre lo genera el
  servidor y las fotos se borran al eliminar el reporte.
- Detrás de un proxy inverso configurá `TRUST_PROXY=1` para que el rate limit use la IP real.
  El rate limiting es en memoria: con más de una instancia hay que usar un almacén compartido.

## Endpoints API

### Autenticación
- `POST /api/auth/register` - Registrar usuario
- `POST /api/auth/login` - Login

### Reportes
- `GET /api/reportes` - Obtener todos los reportes
- `POST /api/reportes` - Crear nuevo reporte
- `GET /api/reportes/:id` - Obtener reporte específico
- `PUT /api/reportes/:id` - Actualizar reporte
- `DELETE /api/reportes/:id` - Eliminar reporte

### Usuarios
- `GET /api/usuarios/:uid` - Obtener perfil
- `PUT /api/usuarios/:uid` - Actualizar perfil

### Salud
- `GET /api/health` - Verificar estado del servidor

## Estructura

```
backend-node/
├── server.js          # Servidor principal
├── package.json       # Dependencias
├── .env              # Variables de entorno
└── README.md         # Este archivo
```
