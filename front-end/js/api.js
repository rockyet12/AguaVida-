// Configuración de la API y almacenamiento de sesión
const API_BASE_URL = window.AGUAVIDA_CONFIG.API_BASE_URL;

const AUTH_STORAGE_KEYS = ['userUID', 'userEmail', 'userName', 'userToken'];

// La sesión vive en localStorage cuando se tilda "Recordame" y en
// sessionStorage cuando no (se borra al cerrar la pestaña).
function readSessionValue(key) {
  const fromSession = sessionStorage.getItem(key);
  if (fromSession !== null) return fromSession;
  return localStorage.getItem(key);
}

function clearSession() {
  AUTH_STORAGE_KEYS.forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
}

function writeSessionValues(values, remember) {
  clearSession();
  const store = remember ? localStorage : sessionStorage;
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      store.setItem(key, String(value));
    }
  });
}

function updateSessionValue(key, value) {
  const store = sessionStorage.getItem('userUID') !== null ? sessionStorage : localStorage;
  const other = store === sessionStorage ? localStorage : sessionStorage;
  other.removeItem(key);
  if (value === undefined || value === null || value === '') {
    store.removeItem(key);
  } else {
    store.setItem(key, String(value));
  }
}

// Cabecera Authorization con el token de sesión emitido por el backend.
function authHeaders() {
  const token = readSessionValue('userToken');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Si la sesión expiró o el token no vale, se limpia y se manda al login
// cuando el usuario está en una página privada.
function handleUnauthorized() {
  clearSession();
  const path = window.location.pathname;
  if (/^\/(home|perfil|reportar)(\.html)?$/.test(path)) {
    window.location.href = '/login.html';
  }
}

async function readError(response, fallback) {
  try {
    const data = await response.json();
    if (data && typeof data.error === 'string' && data.error) return data.error;
  } catch {
    /* la respuesta no era JSON */
  }
  return fallback;
}

// Función para hacer peticiones a la API
async function fetchAPI(endpoint, options = {}) {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
        ...options.headers
      }
    });

    if (response.status === 401 && authHeaders().Authorization) {
      handleUnauthorized();
      throw new Error('Tu sesión expiró o no es válida. Volvé a iniciar sesión.');
    }

    if (!response.ok) {
      const message = await readError(response, 'Error en la petición');
      throw new Error(message);
    }

    return await response.json();
  } catch (error) {
    console.error('Error:', error);
    throw error;
  }
}

// Función para registrar usuario
async function registroAPI(email, password, nombre) {
  return fetchAPI('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, nombre })
  });
}

// Función para login
async function loginAPI(email, password) {
  return fetchAPI('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

// Función para obtener reportes
async function obtenerReportes() {
  return fetchAPI('/reportes');
}

// Función para crear reporte
async function crearReporte(titulo, descripcion, ubicacion, lat, lng, uid) {
  return fetchAPI('/reportes', {
    method: 'POST',
    body: JSON.stringify({ titulo, descripcion, ubicacion, lat, lng, uid })
  });
}

// Función para obtener reportes de un usuario
async function obtenerReportesUsuario(uid) {
  return fetchAPI(`/reportes/usuario/${uid}`);
}

// Función para obtener reporte específico
async function obtenerReporte(id) {
  return fetchAPI(`/reportes/${id}`);
}

// Función para actualizar reporte
async function actualizarReporte(id, titulo, descripcion, estado) {
  return fetchAPI(`/reportes/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ titulo, descripcion, estado })
  });
}

// Función para eliminar reporte
async function eliminarReporte(id) {
  return fetchAPI(`/reportes/${id}`, {
    method: 'DELETE'
  });
}

// Función para obtener perfil
async function obtenerPerfil(uid) {
  return fetchAPI(`/usuarios/${uid}`);
}

// Función para actualizar perfil (nombre y teléfono; dirección solo si se envía)
async function actualizarPerfil(uid, nombre, telefono, direccion) {
  const body = { nombre, telefono };
  if (typeof direccion === 'string') body.direccion = direccion;
  return fetchAPI(`/usuarios/${uid}`, {
    method: 'PUT',
    body: JSON.stringify(body)
  });
}

// Función para verificar salud del servidor
async function verificarServidor() {
  return fetchAPI('/health');
}
