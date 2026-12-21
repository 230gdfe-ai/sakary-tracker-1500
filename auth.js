'use strict';

const AUTH_TOKEN_KEY = 'finance.auth.token.v1';
const THEME_CACHE_KEY = 'finance.theme.cache.v1';
const ALLOWED_NEXT_PAGES = new Set(['index.html', 'transactions.html', 'analytics.html']);

function resolveApiBase() {
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    if (window.location.port === '3000' || window.location.port === '') {
      return '/api';
    }
    return 'http://localhost:3000/api';
  }
  return 'http://localhost:3000/api';
}

const API_BASE = resolveApiBase();

function getRedirectTarget() {
  try {
    const params = new URLSearchParams(window.location.search);
    const next = (params.get('next') || '').trim();
    const cleanPage = next.split('?')[0].replace(/^\/+/, '');
    if (ALLOWED_NEXT_PAGES.has(cleanPage)) {
      return next.replace(/^\/+/, '');
    }
  } catch {}
  return 'index.html';
}

function getStoredToken() {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token) {
  try {
    if (token) window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    else window.localStorage.removeItem(AUTH_TOKEN_KEY);
    // Очищаем старый неавторизованный офлайн-кэш, чтобы данные разных аккаунтов не смешивались
    window.localStorage.removeItem('finance.operations.v1');
    window.localStorage.removeItem('finance.views.v1');
    window.localStorage.removeItem('finance.seeded.v1');
  } catch {}
}

function initTheme() {
  let theme = 'light';
  try {
    const saved = window.localStorage.getItem(THEME_CACHE_KEY);
    if (saved === 'dark' || saved === 'light') theme = saved;
  } catch {}
  document.documentElement.setAttribute('data-theme', theme);

  const toggle = document.getElementById('auth-theme-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        window.localStorage.setItem(THEME_CACHE_KEY, next);
      } catch {}
    });
  }
}

async function checkExistingSession() {
  const token = getStoredToken();
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      method: 'GET',
      headers,
      credentials: 'include',
    });
    if (res.ok) {
      window.location.replace(getRedirectTarget());
    }
  } catch {}
}

function showAlert(msg) {
  const box = document.getElementById('auth-alert');
  const text = document.getElementById('auth-alert-text');
  if (!box || !text) return;
  if (!msg) {
    box.hidden = true;
    text.textContent = '';
  } else {
    text.textContent = msg;
    box.hidden = false;
  }
}

function clearFormErrors(form) {
  showAlert('');
  form.querySelectorAll('.field-error').forEach((el) => {
    el.hidden = true;
    el.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
}

function setFieldError(form, fieldName, msg) {
  const input = form.querySelector(`[name="${fieldName}"]`);
  const errEl = form.querySelector(`[data-error-for="${fieldName}"]`);
  if (input) input.setAttribute('aria-invalid', 'true');
  if (errEl) {
    errEl.textContent = msg;
    errEl.hidden = false;
  }
  return input;
}

function switchTab(mode) {
  const isLogin = mode === 'login';
  const loginTab = document.getElementById('tab-login');
  const regTab = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const heading = document.getElementById('auth-heading');
  const subtitle = document.getElementById('auth-subtitle');

  loginTab.classList.toggle('is-active', isLogin);
  loginTab.setAttribute('aria-selected', isLogin ? 'true' : 'false');
  regTab.classList.toggle('is-active', !isLogin);
  regTab.setAttribute('aria-selected', !isLogin ? 'true' : 'false');

  loginForm.hidden = !isLogin;
  regForm.hidden = isLogin;

  heading.textContent = isLogin ? 'Вход в аккаунт' : 'Регистрация';
  subtitle.textContent = isLogin
    ? 'Войдите, чтобы управлять своими доходами и расходами'
    : 'Создайте личный аккаунт — ваши финансы будут доступны только вам';

  clearFormErrors(loginForm);
  clearFormErrors(regForm);

  const firstInput = (isLogin ? loginForm : regForm).querySelector('input');
  if (firstInput) firstInput.focus();
}

function setupPasswordToggles() {
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
      btn.innerHTML = `<svg class="icon" width="18" height="18"><use href="#icon-${show ? 'eye-off' : 'eye'}"/></svg>`;
    });
  });
}

function setupForms() {
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const loginBtn = document.getElementById('login-submit-btn');
  const regBtn = document.getElementById('register-submit-btn');

  document.getElementById('tab-login').addEventListener('click', () => switchTab('login'));
  document.getElementById('tab-register').addEventListener('click', () => switchTab('register'));

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(loginForm);

    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;
    let firstInvalid = null;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      firstInvalid = firstInvalid || setFieldError(loginForm, 'email', 'Введите корректный email');
    }
    if (!password) {
      firstInvalid = firstInvalid || setFieldError(loginForm, 'password', 'Введите пароль');
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    loginBtn.disabled = true;
    loginBtn.textContent = 'Вход...';
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data && data.errors) {
          for (const [k, msg] of Object.entries(data.errors)) {
            setFieldError(loginForm, k, msg);
          }
        } else {
          showAlert((data && data.error) || 'Неверный email или пароль');
        }
        return;
      }

      if (data && data.token) setStoredToken(data.token);
      window.location.replace(getRedirectTarget());
    } catch {
      showAlert('Сервер недоступен. Убедитесь, что проект запущен (npm start).');
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = 'Войти';
    }
  });

  regForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(regForm);

    const name = regForm.name.value.trim();
    const email = regForm.email.value.trim();
    const password = regForm.password.value;
    const seedDemo = document.getElementById('reg-seed-demo').checked;
    let firstInvalid = null;

    if (!name || name.length < 2) {
      firstInvalid = firstInvalid || setFieldError(regForm, 'name', 'Имя должно содержать минимум 2 символа');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      firstInvalid = firstInvalid || setFieldError(regForm, 'email', 'Введите корректный email');
    }
    if (!password || password.length < 6) {
      firstInvalid = firstInvalid || setFieldError(regForm, 'password', 'Пароль должен содержать не менее 6 символов');
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    regBtn.disabled = true;
    regBtn.textContent = 'Создание аккаунта...';
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, password, seedDemo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data && data.errors) {
          let focused = false;
          for (const [k, msg] of Object.entries(data.errors)) {
            const el = setFieldError(regForm, k, msg);
            if (!focused && el) {
              el.focus();
              focused = true;
            }
          }
        } else {
          showAlert((data && data.error) || 'Не удалось создать аккаунт');
        }
        return;
      }

      if (data && data.token) setStoredToken(data.token);
      window.location.replace(getRedirectTarget());
    } catch {
      showAlert('Сервер недоступен. Убедитесь, что проект запущен (npm start).');
    } finally {
      regBtn.disabled = false;
      regBtn.textContent = 'Создать аккаунт';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  setupPasswordToggles();
  setupForms();
  checkExistingSession();
});
