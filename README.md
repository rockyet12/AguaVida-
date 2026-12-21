# 🌊 Agua Vida - Sistema de Reporte de Problemas de Agua

> Aplicación web para reportar problemas de agua (fugas, falta de servicio, baja presión, agua contaminada) con fotos, ubicación en el mapa y reportes públicos.
>
> **Estado:** funciones principales operativas (registro/login con email y contraseña, creación de reportes con hasta 5 fotos, mapa público y edición de perfil). Hay funciones anunciadas como **próximamente** que todavía no están implementadas (ver más abajo).

## ✨ Funciones disponibles y pendientes

### Operativas
- ✅ **Autenticación con email y contraseña** - Registro y login validando contra Firebase Auth desde el backend, con token de sesión firmado (HMAC-SHA256).
- ✅ **Sesión persistente opcional** - "Recordame" guarda la sesión en `localStorage`; sin marcarlo, usa `sessionStorage` (se borra al cerrar la pestaña).
- ✅ **Reportes** - Título, tipo, descripción, gravedad, dirección, coordenadas y hasta 5 fotos (máx. 5 MB cada una, JPEG/PNG/WebP/GIF).
- ✅ **Mapa público** - Leaflet + OpenStreetMap. Los reportes se pueden consultar sin iniciar sesión; las fotos se sirven desde `/assets/uploads/`.
- ✅ **Perfil** - Edición de nombre y teléfono (API existente) y listado de los reportes propios.
- ✅ **API REST** con validación de datos, límite de intentos, CORS y cabeceras de seguridad (CSP sin scripts ni handlers inline).
- ✅ **Servidor de pruebas local** (`server-test.js`) sin Firebase.
- ✅ **Páginas legales** (privacidad, términos, cookies) y política de cookies alineada con `localStorage`/`sessionStorage`.

### Próximamente (no disponibles todavía)
- ⏳ **Recuperación de contraseña** - El enlace "¿Olvidaste tu contraseña?" quedó como aviso deshabilitado; no hay flujo real de recuperación.
- ⏳ **Login con Google y Facebook** - Botones deshabilitados con la etiqueta "Próximamente".
- ⏳ **Redes sociales oficiales** - Los íconos del footer están deshabilitados y marcados como próximamente.
- ⏳ **Comunidad y comentarios**, **notificaciones**, **estadísticas/tendencias** y **seguimiento de casos** - Tarjetas y textos rotulados como "Próximamente" en la portada.
- ⏳ **Canal de contacto oficial** - Se configura en `front-end/js/config.js`; mientras no haya un correo real cargado, la interfaz muestra "próximamente" y no publica direcciones de ejemplo.

## 🏗️ Arquitectura y puertos

```
Frontend (Express estático, puerto 3000 por defecto)
        │
        ▼  /api
Backend API (Express + Multer + Firebase, puerto 5000 por defecto)
        │
        ├── Firebase Auth (login/registro)
        ├── Cloud Firestore (usuarios y reportes)
        └── Disco local (/front-end/assets/uploads)
```

- **Frontend estático:** `front-end/server.js`, puerto `3000` (variable `PORT`).
- **Backend producción:** `backend-node/server.js`, puerto `5000` por defecto (`PORT` en `.env`).
- **Backend de pruebas local:** `backend-node/server-test.js`, puerto `5001` por defecto (`PORT`).
- En desarrollo con el frontend en `:3000`, `front-end/js/config.js` apunta la API a `http://localhost:5000/api`.
- Con `npm run start:test` (puerto 5001), `server-test.js` sirve también el frontend y la API en el mismo origen: abrí `http://localhost:5001/` y `config.js` usará `/api` sin cambios. Si preferís correr el frontend en otro puerto, definí `window.AGUAVIDA_API_URL` antes de cargar `config.js` (sin scripts inline, por CSP) o editá `front-end/js/config.js`.

## 📁 Estructura del Proyecto

```
AguaVida/
├── backend-node/              # API Express + Multer + Firebase
│   ├── server.js              # Servidor con Firebase
│   ├── server-test.js         # Servidor de prueba local (puerto 5001)
│   ├── security.js            # Validación, CSP, auth y uploads
│   ├── test/api.test.js       # Tests (23/23)
│   ├── package.json
│   ├── .env.example
│   └── README.md
│
├── front-end/                 # Interfaz de usuario
│   ├── index.html             # Portada
│   ├── home.html              # Tablero (requiere sesión)
│   ├── login.html
│   ├── register.html
│   ├── reportar.html          # Formulario de reporte (requiere sesión)
│   ├── mapa.html              # Mapa público de reportes
│   ├── perfil.html            # Perfil y edición (requiere sesión)
│   ├── privacidad.html
│   ├── terminos.html
│   ├── cookies.html
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── assets/
│   │   ├── favicon.svg
│   │   └── uploads/           # Fotos de reportes
│   ├── js/
│   │   ├── config.js          # API, contacto, SITE_URL y centro del mapa
│   │   ├── site.js            # canonical/OG absolutos y año del footer
│   │   ├── contact.js         # Canal de contacto configurable / próximamente
│   │   ├── api.js             # Cliente API y sesión (localStorage/sessionStorage)
│   │   ├── auth.js            # Login, registro, logout y avisos de sesión
│   │   ├── home.js            # Bienvenida y contador de reportes con estado de error
│   │   ├── mapa.js            # Mapa público
│   │   ├── reportar.js        # Formulario multi-paso y fotos
│   │   ├── perfil.js          # Edición de perfil y reportes propios
│   │   ├── legal.js           # Borrar datos de sesión (página de cookies)
│   │   └── firebase.js        # Plantilla sin usar (no está cargada en las páginas)
│   ├── style/                 # global, index, home, auth, reportar, mapa, perfil, legal
│   ├── package.json
│   └── server.js              # Servidor estático de desarrollo (puerto 3000)
│
├── start.sh                   # Inicia backend + frontend
├── test-api.sh                # Pruebas manuales de API
├── verify.sh                  # Verificación del sistema
├── README.md                  # Este archivo
└── ...                        # Documentación histórica del proyecto
```

## 🚀 Inicio Rápido

### Requisitos
- **Node.js** >= 18 (probado con Node 26; los tests usan `fetch`/`FormData` nativos)
- **npm**
- Navegador moderno
- (Opcional) Proyecto de **Firebase** con Authentication y Firestore para producción

### Instalación Local

1. **Clonar el repositorio**
   ```bash
   git clone https://github.com/rockyet12/AguaVida-.git
   cd AguaVida
   ```

2. **Instalar dependencias**
   ```bash
   cd backend-node && npm install
   cd ../front-end && npm install
   cd ..
   ```

3. **Elegir modo de ejecución**

   **A) Servidor de pruebas local sin Firebase (recomendado para probar la UI):**
   ```bash
   cd backend-node
   npm run start:test     # http://localhost:5001/ (frontend + API en el mismo origen)
   ```
   Abrí `http://localhost:5001/`. Los datos viven en memoria y las fotos en `front-end/assets/uploads/`.

   **B) Backend con Firebase + frontend estático separado:**
   ```bash
   cd backend-node
   cp .env.example .env   # completar credenciales de Firebase y SESSION_SECRET
   npm start              # http://localhost:5000/api

   # en otra terminal
   cd front-end
   npm start              # http://localhost:3000
   ```

   También podés usar `bash start.sh` para levantar ambos procesos.

4. **Abrir en el navegador**
   - Con modo A: `http://localhost:5001/`
   - Con modo B: frontend `http://localhost:3000`, API `http://localhost:5000/api`

## 📖 Uso

### Registrarse
1. Abrí `register.html` (o `/register.html`).
2. Completá nombre, correo, teléfono (opcional), contraseña y confirmación.
3. Aceptá los términos y condiciones y la política de privacidad.
4. Hacé clic en "Crear cuenta". El registro con Google/Facebook está deshabilitado (próximamente).

### Iniciar sesión
1. Abrí `login.html`.
2. Ingresá correo y contraseña.
3. Marcá "Recordame en este dispositivo" si querés conservar la sesión en `localStorage` entre aperturas del navegador; si no, se guarda en `sessionStorage`.
4. La recuperación automática de contraseña todavía no está disponible; se muestra un aviso claro en la página.

### Crear un reporte (requiere sesión)
1. Entrá al tablero (`home.html`) y hacé clic en "Reportar".
2. **Paso 1:** título, tipo, descripción y gravedad. Los errores aparecen dentro del paso y llevan el foco al campo inválido.
3. **Paso 2:** dirección o referencia y ubicación en el mapa. Tocá el mapa para elegir el punto. Si no se concede permiso de geolocalización o falla, el mapa queda centrado en **Buenos Aires (CABA)** y se muestra un aviso para elegir el punto manualmente.
4. **Paso 3:** fotos opcionales. Se pueden adjuntar hasta 5; si volvés a elegir archivos, se suman a los anteriores (con aviso y límite). No se usa `capture="camera"`, así que en móvil podés elegir desde la galería.
5. **Paso 4:** revisá y enviá. El reporte queda visible públicamente en el mapa.

### Ver reportes en el mapa
1. Abrí `mapa.html` (no requiere sesión para ver).
2. Los marcadores se colorean según la gravedad: leve (celeste), moderado (amarillo), crítico (rojo).
3. Usá los botones de actualizar y centrar en tu ubicación (con permiso del navegador).

## 🧪 Pruebas

### Suite automática
```bash
cd backend-node
npm test
```
Corre `test/api.test.js` con `NODE_ENV=test` (23 pruebas). Resultado esperado: **23/23 pasan**. Los tests verifican, entre otras cosas, que las páginas se sirvan, enlacen a las páginas legales y no tengan scripts ni handlers inline (CSP sin `unsafe-inline`).

### Verificación manual útil
```bash
cd front-end
node --check js/*.js
node server.js    # en otra terminal: curl -I http://localhost:3000/<pagina>
```

### Servidor de pruebas local (sin Firebase)
```bash
cd backend-node
npm run start:test   # http://localhost:5001
```
`GET /api/stats` existe solo en `server-test.js` (diagnóstico local, requiere sesión admin vía `ADMIN_UIDS`).

### Probar la API manualmente con el servidor activo
```bash
bash test-api.sh
```

## 🔗 API Endpoints

### Autenticación
- `POST /api/auth/register` - Crear usuario
- `POST /api/auth/login` - Autenticarse y obtener token de sesión

### Reportes
- `GET /api/reportes` - Obtener todos los reportes públicos
- `GET /api/reportes/:id` - Obtener un reporte específico
- `GET /api/reportes/usuario/:uid` - Reportes del usuario autenticado
- `POST /api/reportes` - Crear reporte con fotos (requiere sesión)
- `PUT /api/reportes/:id` - Actualizar reporte propio (requiere sesión)
- `DELETE /api/reportes/:id` - Eliminar reporte propio (requiere sesión)

### Usuarios
- `GET /api/usuarios/:uid` - Obtener perfil propio (requiere sesión)
- `PUT /api/usuarios/:uid` - Actualizar nombre/teléfono/dirección propios (requiere sesión)

### Sistema
- `GET /api/health` - Estado del servidor
- `GET /api/stats` - Solo en el servidor de pruebas local (`server-test.js`)

## 🔧 Configuración del frontend (`front-end/js/config.js`)

Todo lo configurable del frontend está centralizado en `config.js`:

- **`API_BASE_URL`** (`window.AGUAVIDA_API_URL`): URL base de la API.
- **`contactEmail` / `supportEmail`** (`window.AGUAVIDA_CONTACT_EMAIL` / `AGUAVIDA_SUPPORT_EMAIL`): canal de contacto real. **Por defecto están vacíos**: la interfaz muestra "próximamente" en lugar de inventar un correo. Para publicar un canal real, cargá un correo existente (por ejemplo `contacto@tu-dominio.com`) y las páginas legales/login lo mostrarán como enlace `mailto:`.
- **`SITE_URL`** (`window.AGUAVIDA_SITE_URL`): dominio público para canonical y Open Graph. `site.js` convierte las rutas relativas de `canonical` y `og:url` a absolutas.
- **`defaultMapCenter` / `defaultMapZoom`**: centro inicial de los mapas (por defecto **Buenos Aires, CABA**: `-34.6037, -58.3816`). Se usa en `mapa.js` y `reportar.js` cuando no hay geolocalización.

### SEO, favicon y recursos
- Cada página incluye `<meta name="description">`, canonical, Open Graph básico, favicon (`/assets/favicon.svg`) y `theme-color`.
- `robots.txt` permite indexar las páginas públicas y bloquea `home.html`, `reportar.html`, `perfil.html` y `/assets/uploads/`.
- `sitemap.xml` lista las páginas públicas. **Reemplazá `https://aguavida.example`** por el dominio real en `sitemap.xml`, `robots.txt` y `SITE_URL` antes de publicar.
- Tipografía: solo **Poppins** (se quitó Playfair Display); se carga con `<link>` y `preconnect`, sin `@import` bloqueante en CSS.
- Los assets de CDN (Bootstrap 5.3.3, Font Awesome 6.4.0, Leaflet 1.9.4) se cargan con `integrity` (SRI) + `crossorigin="anonymous"`. Si actualizás una versión, recalculá el hash o quitá el `integrity` de esa etiqueta. Google Fonts no admite SRI porque el CSS es dinámico.
- Todos los scripts locales y de CDN usan `defer` y se cargan en orden; no hay scripts ni handlers inline.

## 💾 Almacenamiento de Datos

### Desarrollo local (sin Firebase, `server-test.js`)
- **Usuarios y reportes:** memoria RAM
- **Fotos:** disco local `/front-end/assets/uploads/`

### Producción (con Firebase, `server.js`)
- **Usuarios:** Firebase Authentication + Firestore
- **Reportes:** Firestore
- **Fotos:** disco local (o Storage si se configura)

## 🛠️ Configuración Firebase (producción)

1. Creá un proyecto en Firebase Console con Authentication (email/contraseña) y Firestore.
2. Descargá la clave de servicio y configurá las variables en `backend-node/.env` (ver `.env.example`): credenciales de Firebase, `FIREBASE_API_KEY`, `SESSION_SECRET` (mínimo 32 caracteres en producción), `ALLOWED_ORIGINS`, etc.
3. En producción conviene servir el frontend desde el mismo backend (mismo origen) para que `/api` funcione sin CORS.

## 📊 Estructura de Datos (ejemplo)

### Usuario
```json
{
  "uid": "user_1764202892245_rtutum",
  "email": "usuario@example.com",
  "nombre": "Juan García",
  "telefono": "+54 9 11 2345-6789",
  "createdAt": "2026-12-20T00:21:32.245Z",
  "reportesCount": 5
}
```

### Reporte
```json
{
  "id": "report_1764202892528_rvcxxi",
  "titulo": "Fuga de agua",
  "tipo": "fuga",
  "descripcion": "Se ve agua saliendo con presión en la vereda…",
  "gravedad": "critico",
  "ubicacion": "Av. Corrientes y Uruguay, CABA",
  "lat": -34.6037,
  "lng": -58.3816,
  "uid": "user_1764202892245_rtutum",
  "fotos": [
    {
      "filename": "1764202892517-w8v5r8.png",
      "path": "/assets/uploads/1764202892517-w8v5r8.png",
      "size": 289,
      "mimetype": "image/png",
      "uploadedAt": "2026-12-20T00:21:32.528Z"
    }
  ],
  "fotosCount": 1,
  "fecha": "2026-12-20T00:21:32.528Z",
  "estado": "pendiente",
  "respuestas": 0,
  "megustasCount": 0
}
```

## ⚠️ Pendientes antes de un lanzamiento público

- **Contacto real:** definir un correo/ canal oficial y cargarlo en `front-end/js/config.js` (`contactEmail` / `supportEmail`). Hasta entonces las páginas muestran "próximamente".
- **Datos legales:** razón social, domicilio legal y revisión del texto legal con un asesor. Las páginas legales ya no muestran notas internas de "TODO"; este README concentra los pendientes.
- **Recuperación de contraseña:** requiere un flujo real con Firebase Auth/backend (por ejemplo envío de email de restablecimiento). Queda deshabilitada y anunciada como próximamente.
- **Login social (Google/Facebook):** requiere configurar proveedores OAuth en Firebase y el flujo en el frontend. Botones deshabilitados.
- **Dominio real:** reemplazar `https://aguavida.example` en `sitemap.xml`, `robots.txt` y `SITE_URL`, y ajustar `canonical`/Open Graph si corresponde.
- **Funciones anunciadas como próximamente:** comentarios/comunidad, notificaciones, estadísticas y seguimiento de casos.
- **`front-end/js/firebase.js`** es una plantilla sin credenciales reales y **no se carga en ninguna página**; se puede eliminar si no se usa.

## 📚 Documentación adicional

- `ALMACENAMIENTO-BD.md` - Almacenamiento de datos
- `RESULTADOS-PRUEBAS-ALMACENAMIENTO.md` - Resultados históricos de pruebas
- `backend-node/README.md` - Documentación del backend
- Los documentos `COMPLETADO-v2.md`, `ESTADO-IMPLEMENTACION.md`, etc. son históricos y pueden mencionar estados anteriores; tomá este README y los tests como referencia actual.

## 📝 Licencia

MIT. Ver `LICENSE` si está presente en el repositorio.

## 👤 Autor

**Roque** - [GitHub](https://github.com/rockyet12)

## 🙏 Agradecimientos

- [Bootstrap 5](https://getbootstrap.com/) - Framework CSS
- [Leaflet](https://leafletjs.com/) - Mapas interactivos
- [Express.js](https://expressjs.com/) - Framework backend
- [Firebase](https://firebase.google.com/) - Autenticación y base de datos
- [Font Awesome](https://fontawesome.com/) - Iconografía

---

**¡Ayudá a proteger el agua de tu comunidad! 💧**

Versión: 1.0.0
Última actualización: Diciembre 2026
