// ==========================================
// AUTENTICACIÓN - AGUA VIDA
// ==========================================

const API_BASE = window.AGUAVIDA_CONFIG.API_BASE_URL;
let alertTimer = null;

// ============================================
// LOGIN / REGISTRO
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  if (loginForm) {
    loginForm.addEventListener('submit', handleLogin);
  }

  if (registerForm) {
    registerForm.addEventListener('submit', handleRegister);
  }

  // Aviso de sesión activa en login/registro
  const sessionNotice = document.getElementById('sessionNotice');
  if (sessionNotice && isLoggedIn()) {
    sessionNotice.classList.remove('d-none');
    sessionNotice.textContent = 'Ya tenés una sesión iniciada. ';
    const link = document.createElement('a');
    link.href = '/home.html';
    link.className = 'alert-link';
    link.textContent = 'Ir al tablero';
    sessionNotice.appendChild(link);
  }

  // En la portada, si ya hay sesión, cambiamos el acceso al tablero
  const navLoginLink = document.getElementById('navLoginLink');
  const navRegisterLink = document.getElementById('navRegisterLink');
  if (navLoginLink && isLoggedIn()) {
    navLoginLink.textContent = 'Ir al tablero';
    navLoginLink.setAttribute('href', '/home.html');
    if (navRegisterLink) navRegisterLink.classList.add('d-none');
  }

  // Cerrar sesión (reemplaza los antiguos onclick inline, bloqueados por CSP)
  document.querySelectorAll('[data-logout]').forEach((element) => {
    element.addEventListener('click', (event) => {
      event.preventDefault();
      if (isLoggedIn()) {
        logout();
      } else {
        window.location.href = '/login.html';
      }
    });
  });
});

async function handleLogin(e) {
  e.preventDefault();

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  // Validación básica
  if (!email || !password) {
    showAlert('alert-danger', 'Completá todos los campos para iniciar sesión.');
    return;
  }

  if (!isValidEmail(email)) {
    showAlert('alert-danger', 'Ingresá un correo electrónico válido.');
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.ok) {
      const remember = Boolean(document.getElementById('remember')?.checked);
      writeSessionValues(
        {
          userUID: data.uid || '',
          userEmail: email,
          userName: (data.user && data.user.nombre) || email,
          userToken: data.token || ''
        },
        remember
      );

      showAlert('alert-success', 'Sesión iniciada. Redirigiendo al tablero...');

      setTimeout(() => {
        window.location.href = '/home.html';
      }, 1500);
    } else {
      showAlert('alert-danger', data.error || 'No pudimos iniciar sesión. Revisá tu correo y contraseña.');
    }
  } catch (error) {
    console.error('Error:', error);
    showAlert('alert-danger', 'No pudimos conectar con el servicio. Probá de nuevo en unos minutos.');
  }
}

async function handleRegister(e) {
  e.preventDefault();

  const nombre = document.getElementById('nombre').value.trim();
  const email = document.getElementById('email').value.trim();
  const telefono = document.getElementById('telefono').value.trim();
  const password = document.getElementById('password').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  const terms = document.getElementById('terms').checked;

  // Validaciones
  if (!nombre || !email || !password || !confirmPassword) {
    showAlert('alert-danger', 'Completá todos los campos obligatorios.');
    return;
  }

  if (nombre.length < 3) {
    showAlert('alert-danger', 'El nombre debe tener al menos 3 caracteres.');
    return;
  }

  if (!isValidEmail(email)) {
    showAlert('alert-danger', 'Ingresá un correo electrónico válido.');
    return;
  }

  if (password.length < 8) {
    showAlert('alert-danger', 'La contraseña debe tener al menos 8 caracteres.');
    return;
  }

  if (password !== confirmPassword) {
    showAlert('alert-danger', 'Las contraseñas no coinciden.');
    return;
  }

  if (!terms) {
    showAlert('alert-danger', 'Tenés que aceptar los términos y condiciones para crear la cuenta.');
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        nombre,
        telefono
      })
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.ok) {
      showAlert('alert-success', 'Cuenta creada. Redirigiendo al inicio de sesión...');

      setTimeout(() => {
        window.location.href = '/login.html';
      }, 2000);
    } else {
      showAlert('alert-danger', data.error || 'No pudimos crear la cuenta. Revisá los datos e intentá de nuevo.');
    }
  } catch (error) {
    console.error('Error:', error);
    showAlert('alert-danger', 'No pudimos conectar con el servicio. Probá de nuevo en unos minutos.');
  }
}

// ============================================
// FUNCIONES AUXILIARES
// ============================================

function isValidEmail(email) {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
}

function showAlert(type, message) {
  const alertDiv = document.getElementById('alertMessage');
  const alertText = document.getElementById('alertText');

  if (!alertDiv || !alertText) return;

  if (alertTimer) clearTimeout(alertTimer);
  alertDiv.className = `alert ${type} alert-dismissible fade show`;
  alertText.textContent = message;
  alertDiv.style.display = 'block';

  // Auto-descartar después de 8 segundos
  alertTimer = setTimeout(() => {
    alertDiv.style.display = 'none';
  }, 8000);
}

// ============================================
// PROTEGER PÁGINAS
// ============================================

function readAuthValue(key) {
  if (typeof readSessionValue === 'function') return readSessionValue(key);
  return sessionStorage.getItem(key) ?? localStorage.getItem(key);
}

function requireLogin() {
  const userUID = readAuthValue('userUID');
  if (!userUID) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

function logout() {
  if (typeof clearSession === 'function') {
    clearSession();
  } else {
    ['userUID', 'userEmail', 'userName', 'userToken'].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  }
  window.location.href = '/';
}

// ============================================
// INFORMACIÓN DEL USUARIO
// ============================================

function getCurrentUser() {
  return {
    uid: readAuthValue('userUID'),
    email: readAuthValue('userEmail'),
    nombre: readAuthValue('userName')
  };
}

function isLoggedIn() {
  return Boolean(readAuthValue('userUID'));
}
