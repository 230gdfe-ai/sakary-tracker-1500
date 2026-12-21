'use strict';

/* ==========================================================================
   1. Константы и справочники
   ========================================================================== */
const STORAGE_KEYS = {
  operations: 'finance.operations.v1',
  views: 'finance.views.v1',
  settings: 'finance.settings.v1',
  seeded: 'finance.seeded.v1',
  authToken: 'finance.auth.token.v1',
  themeCache: 'finance.theme.cache.v1',
};

const CURRENCIES = {
  RUB: { symbol: '₽', code: 'RUB' },
  USD: { symbol: '$', code: 'USD' },
  EUR: { symbol: '€', code: 'EUR' },
  KZT: { symbol: '₸', code: 'KZT' },
};

const CATEGORIES = {
  expense: [
    { name: 'Аренда', icon: 'home' },
    { name: 'Коммуналка', icon: 'bolt' },
    { name: 'Продукты', icon: 'cart' },
    { name: 'Подписки', icon: 'repeat' },
    { name: 'Транспорт', icon: 'bus' },
    { name: 'Связь', icon: 'phone' },
    { name: 'Здоровье', icon: 'heart' },
    { name: 'Развлечения', icon: 'film' },
    { name: 'Одежда', icon: 'shirt' },
    { name: 'Образование', icon: 'book' },
    { name: 'Кафе и рестораны', icon: 'coffee' },
    { name: 'Прочие расходы', icon: 'dots' },
  ],
  income: [
    { name: 'Зарплата', icon: 'briefcase' },
    { name: 'Подработка', icon: 'laptop' },
    { name: 'Премия', icon: 'star' },
    { name: 'Фриланс', icon: 'code' },
    { name: 'Подарок', icon: 'gift' },
    { name: 'Возврат долга', icon: 'undo' },
    { name: 'Инвестиции', icon: 'chart' },
    { name: 'Прочие доходы', icon: 'dots' },
  ],
};

const CHART_PALETTE = [
  '#4E9A4A',
  '#7CB342',
  '#F2B14A',
  '#D85A5A',
  '#2E7D32',
  '#A5C98A',
  '#8D6E63',
  '#9AA89A',
];

const DEFAULT_FILTERS = {
  type: 'all',
  category: 'all',
  month: 'all',
  query: '',
};

const DEFAULT_SORT = {
  key: 'date',
  dir: 'desc',
};

const DEFAULT_SETTINGS = {
  theme: 'light',
  currency: 'RUB',
};

/* ==========================================================================
   2. Утилиты
   ========================================================================== */
function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function toLocalYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayYMD() {
  return toLocalYMD(new Date());
}

function maxAllowedDateYMD() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return toLocalYMD(d);
}

function parseYMD(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function getPrevMonthKey(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getCategoryIcon(type, name) {
  const list = CATEGORIES[type] || [];
  const found = list.find((c) => c.name === name);
  return found ? found.icon : 'dots';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightMatch(text, query) {
  const safe = escapeHtml(text);
  const q = query.trim();
  if (!q) return safe;
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safe.replace(new RegExp(`(${escapedQ})`, 'gi'), '<mark>$1</mark>');
}

function formatMoney(minor, currencyCode, options = {}) {
  const { signed = false, type = null } = options;
  const sym = (CURRENCIES[currencyCode] || CURRENCIES.RUB).symbol;
  const absVal = Math.abs(minor) / 100;
  const hasCents = Math.abs(minor) % 100 !== 0;
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(absVal);

  let prefix = '';
  if (signed && type === 'income') prefix = '+';
  else if (signed && type === 'expense') prefix = '−';
  else if (minor < 0) prefix = '−';

  return `${prefix}${formatted} ${sym}`;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  const raw = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(d);
  return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/\s*г\.?$/, '');
}

function formatShortMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(d).replace('.', '');
}

function formatGroupDate(ymd) {
  const today = todayYMD();
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = toLocalYMD(yestDate);
  if (ymd === today) return 'Сегодня';
  if (ymd === yesterday) return 'Вчера';
  const d = parseYMD(ymd);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    weekday: 'short',
  }).format(d);
}

function formatShortDate(ymd) {
  const d = parseYMD(ymd);
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function formatFullDate(ymd) {
  const d = parseYMD(ymd);
  return new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

function formatTime(ts) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isMobileLayout() {
  return window.innerWidth < 1100;
}

/* ==========================================================================
   3. API-клиент (Node.js + Turso) с авторизацией и локальное хранилище
   ========================================================================== */
function getCurrentPageForNext() {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  return page + (window.location.search || '');
}

function redirectToAuth() {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.authToken);
    window.localStorage.removeItem(STORAGE_KEYS.operations);
    window.localStorage.removeItem(STORAGE_KEYS.views);
    window.localStorage.removeItem(STORAGE_KEYS.seeded);
  } catch {}
  const next = encodeURIComponent(getCurrentPageForNext());
  window.location.replace(`auth.html?next=${next}`);
}

const api = {
  connected: false,
  engine: null,
  baseUrl: '/api',

  getToken() {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.authToken);
    } catch {
      return null;
    }
  },

  buildHeaders(hasBody = false) {
    const headers = { Accept: 'application/json' };
    const token = this.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (hasBody) headers['Content-Type'] = 'application/json';
    return headers;
  },

  async probeAndBootstrap() {
    const candidates = [];
    const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    if (isHttp) {
      candidates.push('/api');
      if (window.location.port !== '3000') {
        candidates.push('http://localhost:3000/api');
      }
    } else {
      candidates.push('http://localhost:3000/api');
    }

    for (const base of candidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(`${base}/bootstrap`, {
          method: 'GET',
          headers: this.buildHeaders(false),
          credentials: 'include',
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status === 401) {
          this.baseUrl = base;
          redirectToAuth();
          return { redirecting: true };
        }

        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.operations)) {
            this.baseUrl = base;
            this.connected = true;
            this.engine = data.engine || 'sqlite';
            return data;
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }

    this.connected = false;
    this.engine = null;
    return null;
  },

  async request(method, endpoint, body) {
    if (!this.connected) return null;
    const hasBody = body !== undefined;
    const opts = {
      method,
      headers: this.buildHeaders(hasBody),
      credentials: 'include',
    };
    if (hasBody) {
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(`${this.baseUrl}${endpoint}`, opts);
    if (res.status === 401) {
      redirectToAuth();
      throw new Error('Сессия истекла, войдите снова');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data && data.error) || `Ошибка сервера (${res.status})`);
    }
    storage.lastSavedAt = Date.now();
    updateFooterMeta();
    return data;
  },

  sync(method, endpoint, body) {
    if (!this.connected) return Promise.resolve(null);
    return this.request(method, endpoint, body).catch((err) => {
      console.error('[API Sync Error]', err);
      showToast(err.message || 'Не удалось сохранить изменения на сервере', 'danger');
      return null;
    });
  },

  async logout() {
    try {
      await fetch(`${this.baseUrl}/auth/logout`, {
        method: 'POST',
        headers: this.buildHeaders(false),
        credentials: 'include',
      });
    } catch {}
    redirectToAuth();
  },
};

function updateStorageFooterNotice() {
  const infoP = document.querySelector('.footer-info > p:first-child');
  if (!infoP) return;
  if (api.connected) {
    const dbText =
      api.engine === 'turso'
        ? 'облачной базе данных Turso (libSQL)'
        : 'базе данных SQLite (libSQL) на сервере Node.js';
    const userPrefix = state.user ? `Аккаунт: ${state.user.name} (${state.user.email}) · ` : '';
    infoP.textContent = `${userPrefix}Данные изолированы и хранятся в ${dbText}.`;
  }
}

function renderUserHeader() {
  const actions = document.querySelector('.header-actions');
  if (!actions) return;
  const existing = document.getElementById('header-user-badge');
  if (!state.user) {
    if (existing) existing.remove();
    return;
  }

  const initial = (state.user.name || state.user.email || '?').trim().charAt(0).toUpperCase();
  const badge = existing || document.createElement('div');
  badge.id = 'header-user-badge';
  badge.className = 'user-badge';
  badge.title = `${state.user.name} (${state.user.email})`;
  badge.innerHTML = `
    <span class="user-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
    <span class="user-name">${escapeHtml(state.user.name)}</span>
    <button type="button" id="header-logout-btn" class="user-logout-btn" title="Выйти из аккаунта" aria-label="Выйти из аккаунта">
      <svg class="icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
        <polyline points="16 17 21 12 16 7"/>
        <line x1="21" y1="12" x2="9" y2="12"/>
      </svg>
      <span class="user-logout-text">Выйти</span>
    </button>
  `;

  if (!existing) {
    actions.appendChild(badge);
  }
  const logoutBtn = document.getElementById('header-logout-btn');
  if (logoutBtn) {
    logoutBtn.onclick = () => api.logout();
  }
}

const storage = {
  available: true,
  lastSavedAt: null,

  checkBanner() {
    const banner = document.getElementById('storage-banner');
    if (banner) banner.hidden = this.available;
  },

  readJSON(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return { ok: true, value: fallback, missing: true };
      return { ok: true, value: JSON.parse(raw), missing: false };
    } catch (err) {
      if (err && err.name !== 'SyntaxError') {
        this.available = false;
        this.checkBanner();
      }
      return { ok: false, value: fallback, missing: false };
    }
  },

  writeJSON(key, value) {
    this.lastSavedAt = Date.now();
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      this.available = false;
      this.checkBanner();
      return false;
    }
  },

  writeRaw(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (err) {
      this.available = false;
      this.checkBanner();
      return false;
    }
  },

  getRaw(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      this.available = false;
      this.checkBanner();
      return null;
    }
  },
};

/* ==========================================================================
   4. Демо-данные (Seed)
   ========================================================================== */
function buildSeedOperations() {
  const now = new Date();
  const todayDay = now.getDate();
  const baseTs = now.getTime() - 1000 * 60 * 60 * 24;

  const template = [
    // Месяц 0 (текущий)
    { off: 0, day: 1, type: 'expense', cat: 'Аренда', amt: 25000, comment: 'Аренда квартиры' },
    { off: 0, day: 3, type: 'expense', cat: 'Коммуналка', amt: 6200, comment: 'Электричество, вода, отопление' },
    { off: 0, day: 4, type: 'expense', cat: 'Подписки', amt: 299, comment: 'Яндекс Плюс' },
    { off: 0, day: 4, type: 'expense', cat: 'Подписки', amt: 199, comment: 'iCloud 200 ГБ' },
    { off: 0, day: 5, type: 'expense', cat: 'Продукты', amt: 3420, comment: 'Пятёрочка, закупка на неделю' },
    { off: 0, day: 6, type: 'expense', cat: 'Транспорт', amt: 1200, comment: 'Пополнение тройки' },
    { off: 0, day: 7, type: 'expense', cat: 'Кафе и рестораны', amt: 890, comment: 'Обед с коллегами' },
    { off: 0, day: 8, type: 'expense', cat: 'Продукты', amt: 2180, comment: 'ВкусВилл' },
    { off: 0, day: 9, type: 'income', cat: 'Фриланс', amt: 25000, comment: 'Лендинг для кофейни' },
    { off: 0, day: 10, type: 'income', cat: 'Зарплата', amt: 60000, comment: 'Аванс' },
    { off: 0, day: 11, type: 'expense', cat: 'Связь', amt: 650, comment: 'Мобильная связь' },
    { off: 0, day: 12, type: 'expense', cat: 'Развлечения', amt: 1500, comment: 'Кино' },
    { off: 0, day: 13, type: 'expense', cat: 'Продукты', amt: 2760, comment: 'Рынок, овощи и фрукты' },
    { off: 0, day: Math.min(14, todayDay), type: 'expense', cat: 'Здоровье', amt: 1800, comment: 'Аптека' },
    // Месяц -1
    { off: -1, day: 1, type: 'expense', cat: 'Аренда', amt: 25000, comment: 'Аренда квартиры' },
    { off: -1, day: 3, type: 'expense', cat: 'Коммуналка', amt: 5900, comment: 'Коммунальные услуги' },
    { off: -1, day: 4, type: 'expense', cat: 'Подписки', amt: 299, comment: 'Яндекс Плюс' },
    { off: -1, day: 4, type: 'expense', cat: 'Подписки', amt: 199, comment: 'iCloud' },
    { off: -1, day: 5, type: 'expense', cat: 'Продукты', amt: 3150, comment: 'Закупка' },
    { off: -1, day: 8, type: 'expense', cat: 'Одежда', amt: 4900, comment: 'Зимняя куртка' },
    { off: -1, day: 10, type: 'income', cat: 'Зарплата', amt: 60000, comment: 'Аванс' },
    { off: -1, day: 12, type: 'expense', cat: 'Транспорт', amt: 1200, comment: 'Проездной' },
    { off: -1, day: 15, type: 'expense', cat: 'Продукты', amt: 2890, comment: 'Супермаркет' },
    { off: -1, day: 18, type: 'income', cat: 'Премия', amt: 20000, comment: 'Квартальная премия' },
    { off: -1, day: 20, type: 'expense', cat: 'Образование', amt: 3500, comment: 'Курс английского' },
    { off: -1, day: 22, type: 'expense', cat: 'Кафе и рестораны', amt: 1240, comment: 'Ужин' },
    { off: -1, day: 25, type: 'income', cat: 'Зарплата', amt: 95000, comment: 'Зарплата' },
    { off: -1, day: 27, type: 'expense', cat: 'Продукты', amt: 3310, comment: 'Закупка' },
    // Месяц -2
    { off: -2, day: 1, type: 'expense', cat: 'Аренда', amt: 25000, comment: 'Аренда квартиры' },
    { off: -2, day: 3, type: 'expense', cat: 'Коммуналка', amt: 5400, comment: 'Коммунальные услуги' },
    { off: -2, day: 5, type: 'expense', cat: 'Продукты', amt: 2980, comment: 'Закупка' },
    { off: -2, day: 10, type: 'income', cat: 'Зарплата', amt: 60000, comment: 'Аванс' },
    { off: -2, day: 14, type: 'income', cat: 'Подработка', amt: 12000, comment: 'Сборка мебели' },
    { off: -2, day: 16, type: 'expense', cat: 'Здоровье', amt: 2600, comment: 'Стоматолог' },
    { off: -2, day: 20, type: 'expense', cat: 'Продукты', amt: 3050, comment: 'Супермаркет' },
    { off: -2, day: 25, type: 'income', cat: 'Зарплата', amt: 95000, comment: 'Зарплата' },
    { off: -2, day: 28, type: 'income', cat: 'Подарок', amt: 5000, comment: 'День рождения' },
  ];

  const ops = [];
  template.forEach((item, idx) => {
    if (item.off === 0 && item.day > todayDay) return;
    const targetMonth = new Date(now.getFullYear(), now.getMonth() + item.off, 1);
    const maxDaysInMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
    const safeDay = Math.min(item.day, maxDaysInMonth);
    const opDate = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), safeDay);
    const ts = baseTs + idx * 1000;
    ops.push({
      id: `seed-${idx + 1}`,
      type: item.type,
      amountMinor: item.amt * 100,
      category: item.cat,
      date: toLocalYMD(opDate),
      comment: item.comment,
      createdAt: ts,
      updatedAt: ts,
    });
  });
  return ops;
}

/* ==========================================================================
   5. Центральный State
   ========================================================================== */
const state = {
  user: null,
  operations: [],
  views: [],
  settings: { ...DEFAULT_SETTINGS },
  filters: { ...DEFAULT_FILTERS },
  sort: { ...DEFAULT_SORT },
  activeViewId: null,
  selectedIds: new Set(),
  lastAddedId: null,
  undoPayload: null,
  pendingImportOps: null,
  drawer: {
    open: false,
    mode: null, // 'details' | 'edit' | 'add'
    opId: null,
    opener: null,
  },
  modal: {
    open: false,
    type: null, // 'confirm' | 'import'
    opener: null,
    onConfirm: null,
  },
};

const kpiAnimState = {
  balance: { val: 0, raf: null },
  income: { val: 0, raf: null },
  expense: { val: 0, raf: null },
};

/* ==========================================================================
   6. Загрузка и сохранение
   ========================================================================== */
async function loadInitialData() {
  const remoteData = await api.probeAndBootstrap();
  if (remoteData && remoteData.redirecting) {
    return { redirecting: true };
  }
  if (remoteData) {
    state.user = remoteData.user || null;
    const s = remoteData.settings && typeof remoteData.settings === 'object' ? remoteData.settings : {};
    state.settings = {
      theme: s.theme === 'dark' ? 'dark' : 'light',
      currency: CURRENCIES[s.currency] ? s.currency : 'RUB',
    };
    state.views = Array.isArray(remoteData.views) ? remoteData.views : [];
    state.operations = Array.isArray(remoteData.operations) ? remoteData.operations : [];
    storage.lastSavedAt = Date.now();

    storage.writeRaw(STORAGE_KEYS.themeCache, state.settings.theme);
    storage.available = true;
    storage.checkBanner();
    renderUserHeader();
    updateStorageFooterNotice();
    return { ok: true };
  }

  const settingsRes = storage.readJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  if (!settingsRes.ok) {
    showToast('Повреждённые настройки сброшены', 'warning');
  }
  const s = settingsRes.value && typeof settingsRes.value === 'object' ? settingsRes.value : {};
  state.settings = {
    theme: s.theme === 'light' ? 'light' : 'dark',
    currency: CURRENCIES[s.currency] ? s.currency : 'RUB',
  };

  const viewsRes = storage.readJSON(STORAGE_KEYS.views, []);
  if (!viewsRes.ok) {
    showToast('Повреждённый список представлений сброшен', 'warning');
  }
  state.views = Array.isArray(viewsRes.value) ? viewsRes.value : [];

  const opsRes = storage.readJSON(STORAGE_KEYS.operations, []);
  if (!opsRes.ok) {
    showToast('Повреждённые данные операций сброшены', 'warning');
  }
  state.operations = Array.isArray(opsRes.value) ? opsRes.value : [];

  const isSeeded = storage.getRaw(STORAGE_KEYS.seeded) === '1';
  if (!isSeeded && state.operations.length === 0) {
    state.operations = buildSeedOperations();
    storage.writeJSON(STORAGE_KEYS.operations, state.operations);
    storage.writeRaw(STORAGE_KEYS.seeded, '1');
  }

  storage.checkBanner();
  return { ok: true };
}

function persistOperations() {
  if (!api.connected) {
    storage.writeJSON(STORAGE_KEYS.operations, state.operations);
  } else {
    storage.lastSavedAt = Date.now();
  }
  updateFooterMeta();
}

function persistViews() {
  if (!api.connected) {
    storage.writeJSON(STORAGE_KEYS.views, state.views);
  } else {
    storage.lastSavedAt = Date.now();
  }
  updateFooterMeta();
}

function persistSettings() {
  storage.writeRaw(STORAGE_KEYS.themeCache, state.settings.theme);
  if (!api.connected) {
    storage.writeJSON(STORAGE_KEYS.settings, state.settings);
  }
  api.sync('PUT', '/settings', state.settings);
}

/* ==========================================================================
   7. Вычисления и фильтрация
   ========================================================================== */
function getFilteredOperations() {
  const { type, category, month, query } = state.filters;
  const q = query.trim().toLowerCase();

  return state.operations.filter((op) => {
    if (type !== 'all' && op.type !== type) return false;
    if (category !== 'all' && op.category !== category) return false;
    if (month !== 'all' && op.date.slice(0, 7) !== month) return false;
    if (q) {
      const matchComment = (op.comment || '').toLowerCase().includes(q);
      const matchCat = op.category.toLowerCase().includes(q);
      if (!matchComment && !matchCat) return false;
    }
    return true;
  });
}

function sortOperations(ops) {
  const { key, dir } = state.sort;
  const mult = dir === 'asc' ? 1 : -1;
  return [...ops].sort((a, b) => {
    if (key === 'date') {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp * mult;
      return (a.createdAt - b.createdAt) * mult;
    }
    if (key === 'category') {
      const cmp = a.category.localeCompare(b.category, 'ru');
      if (cmp !== 0) return cmp * mult;
      return b.date.localeCompare(a.date);
    }
    if (key === 'amount') {
      const cmp = a.amountMinor - b.amountMinor;
      if (cmp !== 0) return cmp * mult;
      return b.date.localeCompare(a.date);
    }
    return 0;
  });
}

function hasActiveFilters() {
  const f = state.filters;
  return f.type !== 'all' || f.category !== 'all' || f.month !== 'all' || f.query.trim() !== '';
}

function calcTotals(ops) {
  let income = 0;
  let expense = 0;
  for (const op of ops) {
    if (op.type === 'income') income += op.amountMinor;
    else expense += op.amountMinor;
  }
  return { income, expense, balance: income - expense };
}

function calcMonthDelta(opType) {
  const targetYm = state.filters.month !== 'all' ? state.filters.month : todayYMD().slice(0, 7);
  const prevYm = getPrevMonthKey(targetYm);

  let cur = 0;
  let prev = 0;
  for (const op of state.operations) {
    if (op.type !== opType) continue;
    const ym = op.date.slice(0, 7);
    if (ym === targetYm) cur += op.amountMinor;
    else if (ym === prevYm) prev += op.amountMinor;
  }
  if (prev === 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

/* ==========================================================================
   8. Тосты и Undo
   ========================================================================== */
const toastTimers = new Map();

function dismissToast(toastEl) {
  if (!toastEl || !toastEl.parentNode) return;
  const timer = toastTimers.get(toastEl);
  if (timer) {
    clearTimeout(timer.id);
    toastTimers.delete(toastEl);
  }
  toastEl.remove();
}

function showToast(message, variant = 'info', options = {}) {
  const container = document.getElementById('toast-container');
  const { duration = 4000, undoAction = null } = options;

  // Если это undo-тост, удаляем предыдущий undo-тост
  if (undoAction) {
    const existingUndo = container.querySelector('.toast[data-undo="true"]');
    if (existingUndo) dismissToast(existingUndo);
  }

  // Максимум 3 тоста
  while (container.children.length >= 3) {
    dismissToast(container.firstElementChild);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast--${variant}`;
  if (undoAction) toast.dataset.undo = 'true';

  const iconName =
    variant === 'success' ? 'check' :
    variant === 'danger' ? 'alert' :
    variant === 'warning' ? 'alert' : 'info';

  toast.innerHTML = `
    <div class="toast-body">
      <svg class="icon" width="18" height="18"><use href="#icon-${iconName}"/></svg>
      <span>${escapeHtml(message)}</span>
    </div>
    <div class="toast-actions">
      ${undoAction ? '<button type="button" class="btn btn-ghost btn-sm toast-undo-btn">Отменить</button>' : ''}
      <button type="button" class="chip-icon-action toast-close-btn" aria-label="Закрыть уведомление">
        <svg class="icon" width="16" height="16"><use href="#icon-x"/></svg>
      </button>
    </div>
    ${undoAction ? '<div class="toast-progress"></div>' : ''}
  `;

  toast.querySelector('.toast-close-btn').addEventListener('click', () => dismissToast(toast));

  if (undoAction) {
    toast.querySelector('.toast-undo-btn').addEventListener('click', () => {
      undoAction();
      dismissToast(toast);
    });
  }

  container.appendChild(toast);

  let remaining = duration;
  let startedAt = Date.now();
  const progressBar = toast.querySelector('.toast-progress');

  function startTimer() {
    startedAt = Date.now();
    if (progressBar && !prefersReducedMotion()) {
      progressBar.style.transition = `transform ${remaining}ms linear`;
      requestAnimationFrame(() => {
        progressBar.style.transform = 'scaleX(0)';
      });
    }
    const id = setTimeout(() => {
      if (undoAction) state.undoPayload = null;
      dismissToast(toast);
    }, remaining);
    toastTimers.set(toast, { id });
  }

  function pauseTimer() {
    const t = toastTimers.get(toast);
    if (t) {
      clearTimeout(t.id);
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
      if (progressBar) {
        const ratio = remaining / duration;
        progressBar.style.transition = 'none';
        progressBar.style.transform = `scaleX(${ratio})`;
      }
    }
  }

  toast.addEventListener('mouseenter', pauseTimer);
  toast.addEventListener('mouseleave', startTimer);
  startTimer();
}

/* ==========================================================================
   9. Рендер: Тема, Валюта, Сводка (KPI), Графики, Таблица
   ========================================================================== */
function applyThemeAndCurrency() {
  document.documentElement.setAttribute('data-theme', state.settings.theme);
  const currSelect = document.getElementById('currency-select');
  if (currSelect) currSelect.value = state.settings.currency;
}

function animateKpiValue(el, key, targetMinor) {
  if (kpiAnimState[key].raf) {
    cancelAnimationFrame(kpiAnimState[key].raf);
    kpiAnimState[key].raf = null;
  }

  if (prefersReducedMotion()) {
    kpiAnimState[key].val = targetMinor;
    el.textContent = formatMoney(targetMinor, state.settings.currency);
    return;
  }

  const startVal = kpiAnimState[key].val;
  if (startVal === targetMinor) {
    el.textContent = formatMoney(targetMinor, state.settings.currency);
    return;
  }

  const duration = 500;
  const startTs = performance.now();

  function tick(now) {
    const t = Math.min(1, (now - startTs) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = Math.round(startVal + (targetMinor - startVal) * eased);
    kpiAnimState[key].val = current;
    el.textContent = formatMoney(current, state.settings.currency);
    if (t < 1) {
      kpiAnimState[key].raf = requestAnimationFrame(tick);
    } else {
      kpiAnimState[key].val = targetMinor;
      kpiAnimState[key].raf = null;
    }
  }

  kpiAnimState[key].raf = requestAnimationFrame(tick);
}

function renderOverview(filteredOps) {
  const balanceEl = document.getElementById('kpi-balance');
  if (!balanceEl) return;

  const allTotals = calcTotals(state.operations);
  const filteredTotals = calcTotals(filteredOps);

  balanceEl.classList.toggle('kpi-value--expense', allTotals.balance < 0);
  animateKpiValue(balanceEl, 'balance', allTotals.balance);

  animateKpiValue(document.getElementById('kpi-income'), 'income', filteredTotals.income);
  animateKpiValue(document.getElementById('kpi-expense'), 'expense', filteredTotals.expense);

  const incDelta = calcMonthDelta('income');
  const incDeltaEl = document.getElementById('kpi-income-delta');
  if (incDelta === null) {
    incDeltaEl.textContent = '— к пред. месяцу';
    incDeltaEl.className = 'kpi-delta';
  } else {
    const arrow = incDelta >= 0 ? '▲' : '▼';
    incDeltaEl.textContent = `${arrow} ${Math.abs(incDelta)}% к пред. месяцу`;
    incDeltaEl.className = `kpi-delta ${incDelta >= 0 ? 'kpi-delta--up-good' : 'kpi-delta--down-bad'}`;
  }

  const expDelta = calcMonthDelta('expense');
  const expDeltaEl = document.getElementById('kpi-expense-delta');
  if (expDelta === null) {
    expDeltaEl.textContent = '— к пред. месяцу';
    expDeltaEl.className = 'kpi-delta';
  } else {
    const arrow = expDelta >= 0 ? '▲' : '▼';
    expDeltaEl.textContent = `${arrow} ${Math.abs(expDelta)}% к пред. месяцу`;
    expDeltaEl.className = `kpi-delta ${expDelta > 0 ? 'kpi-delta--up-bad' : 'kpi-delta--down-good'}`;
  }

  const savingsEl = document.getElementById('kpi-savings');
  const savingsBar = document.getElementById('kpi-savings-bar');
  if (filteredTotals.income === 0) {
    savingsEl.textContent = '—';
    savingsEl.style.color = 'var(--ink-0)';
    savingsBar.style.width = '0%';
  } else {
    const rate = Math.round(((filteredTotals.income - filteredTotals.expense) / filteredTotals.income) * 100);
    savingsEl.textContent = `${rate}%`;
    savingsEl.style.color = rate >= 0 ? 'var(--income)' : 'var(--expense)';
    savingsBar.style.width = `${Math.max(0, Math.min(100, rate))}%`;
    savingsBar.style.backgroundColor = rate >= 0 ? 'var(--income)' : 'var(--expense)';
  }

  const periodLabel = state.filters.month === 'all' ? 'все месяцы' : formatMonthLabel(state.filters.month);
  document.getElementById('overview-status').textContent = `${filteredOps.length} операций · период: ${periodLabel}`;
}

function renderFilterSelects() {
  const catSelect = document.getElementById('filter-category');
  const monthSelect = document.getElementById('filter-month');
  if (!catSelect || !monthSelect) return;
  const prevCat = state.filters.category;
  const type = state.filters.type;

  const cats =
    type === 'income' ? CATEGORIES.income :
    type === 'expense' ? CATEGORIES.expense :
    [...CATEGORIES.expense, ...CATEGORIES.income];

  catSelect.innerHTML = '<option value="all">Все категории</option>';
  for (const c of cats) {
    const opt = document.createElement('option');
    opt.value = c.name;
    opt.textContent = c.name;
    catSelect.appendChild(opt);
  }
  const hasPrevCat = cats.some((c) => c.name === prevCat);
  state.filters.category = hasPrevCat ? prevCat : 'all';
  catSelect.value = state.filters.category;

  const prevMonth = state.filters.month;
  const monthsSet = new Set(state.operations.map((op) => op.date.slice(0, 7)));
  if (prevMonth !== 'all') monthsSet.add(prevMonth);
  const months = [...monthsSet].sort((a, b) => b.localeCompare(a));

  monthSelect.innerHTML = '<option value="all">Все месяцы</option>';
  for (const ym of months) {
    const opt = document.createElement('option');
    opt.value = ym;
    opt.textContent = formatMonthLabel(ym);
    monthSelect.appendChild(opt);
  }
  monthSelect.value = state.filters.month;

  document.getElementById('reset-filters-btn').hidden = !hasActiveFilters();

  // Синхронизируем сегмент типа
  document.querySelectorAll('#filter-type-group .seg-btn').forEach((btn) => {
    const active = btn.dataset.type === state.filters.type;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function renderLedger(filteredOps) {
  const tbody = document.getElementById('ledger-tbody');
  const tableWrap = document.getElementById('ledger-table-wrap');
  const emptyEl = document.getElementById('ledger-empty');
  if (!tbody || !tableWrap || !emptyEl) return;
  const sorted = sortOperations(filteredOps);

  // Сортировка в заголовках
  document.querySelectorAll('.sort-btn').forEach((btn) => {
    const th = btn.closest('th');
    const isActive = btn.dataset.sort === state.sort.key;
    btn.classList.toggle('is-active', isActive);
    const indicator = btn.querySelector('.sort-indicator');
    if (isActive) {
      indicator.textContent = state.sort.dir === 'asc' ? '▲' : '▼';
      th.setAttribute('aria-sort', state.sort.dir === 'asc' ? 'ascending' : 'descending');
    } else {
      indicator.textContent = '';
      th.setAttribute('aria-sort', 'none');
    }
  });

  if (sorted.length === 0) {
    tableWrap.hidden = true;
    emptyEl.hidden = false;
    if (state.operations.length === 0) {
      emptyEl.innerHTML = `
        <div class="empty-illustration"><svg class="icon" width="28" height="28"><use href="#icon-wallet"/></svg></div>
        <h3 class="empty-title">Операций пока нет</h3>
        <p>Добавьте первый доход или расход, чтобы увидеть статистику.</p>
        <button type="button" class="btn btn-primary" id="empty-add-btn">Добавить первую</button>
      `;
      document.getElementById('empty-add-btn').addEventListener('click', () => focusOrOpenAddForm());
    } else {
      emptyEl.innerHTML = `
        <div class="empty-illustration"><svg class="icon" width="28" height="28"><use href="#icon-search"/></svg></div>
        <h3 class="empty-title">Ничего не найдено</h3>
        <p>Попробуйте изменить параметры поиска или фильтры.</p>
        <button type="button" class="btn btn-ghost" id="empty-reset-btn">Сбросить фильтры</button>
      `;
      document.getElementById('empty-reset-btn').addEventListener('click', resetFilters);
    }
    updateBulkUI(sorted);
    return;
  }

  tableWrap.hidden = false;
  emptyEl.hidden = true;

  const frag = document.createDocumentFragment();
  const groupByDate = state.sort.key === 'date';
  let lastGroup = null;
  const q = state.filters.query;

  for (const op of sorted) {
    if (groupByDate && op.date !== lastGroup) {
      lastGroup = op.date;
      const grpTr = document.createElement('tr');
      grpTr.className = 'ledger-group-row';
      grpTr.innerHTML = `<td colspan="7">${escapeHtml(formatGroupDate(op.date))}</td>`;
      frag.appendChild(grpTr);
    }

    const tr = document.createElement('tr');
    tr.className = 'ledger-row';
    if (op.id === state.lastAddedId) {
      tr.classList.add(op.type === 'income' ? 'is-new-income' : 'is-new-expense');
    }
    tr.dataset.id = op.id;

    const icon = getCategoryIcon(op.type, op.category);
    const checked = state.selectedIds.has(op.id) ? 'checked' : '';
    const typeLabel = op.type === 'income' ? 'Доход' : 'Расход';
    const amountStr = formatMoney(op.amountMinor, state.settings.currency, { signed: true, type: op.type });

    tr.innerHTML = `
      <td class="col-check">
        <label class="checkbox-wrap" aria-label="Выбрать операцию">
          <input type="checkbox" class="row-checkbox" data-id="${escapeHtml(op.id)}" ${checked}>
          <span class="checkbox-box"></span>
        </label>
      </td>
      <td class="col-date">${escapeHtml(formatShortDate(op.date))}</td>
      <td class="col-cat">
        <span class="cat-cell">
          <span class="cat-badge-icon cat-badge-icon--${op.type}">
            <svg class="icon" width="16" height="16"><use href="#icon-${icon}"/></svg>
          </span>
          <span>${highlightMatch(op.category, q)}</span>
        </span>
      </td>
      <td class="col-comment" title="${escapeHtml(op.comment || '')}">${op.comment ? highlightMatch(op.comment, q) : '<span style="color:var(--ink-2)">—</span>'}</td>
      <td class="col-type"><span class="type-pill type-pill--${op.type}">${typeLabel}</span></td>
      <td class="col-amount tabular-nums amount-${op.type}">${escapeHtml(amountStr)}</td>
      <td class="col-actions">
        <div class="row-actions">
          <button type="button" class="row-action-btn" data-action="edit" data-id="${escapeHtml(op.id)}" aria-label="Редактировать" title="Редактировать">
            <svg class="icon" width="15" height="15"><use href="#icon-edit"/></svg>
          </button>
          <button type="button" class="row-action-btn" data-action="duplicate" data-id="${escapeHtml(op.id)}" aria-label="Дублировать" title="Дублировать">
            <svg class="icon" width="15" height="15"><use href="#icon-copy"/></svg>
          </button>
          <button type="button" class="row-action-btn row-action-btn--danger" data-action="delete" data-id="${escapeHtml(op.id)}" aria-label="Удалить" title="Удалить">
            <svg class="icon" width="15" height="15"><use href="#icon-trash"/></svg>
          </button>
        </div>
      </td>
    `;
    frag.appendChild(tr);
  }

  tbody.innerHTML = '';
  tbody.appendChild(frag);
  state.lastAddedId = null;
  updateBulkUI(sorted);
}

function updateBulkUI(visibleOps) {
  const visibleIds = new Set(visibleOps.map((o) => o.id));
  for (const id of [...state.selectedIds]) {
    if (!visibleIds.has(id)) state.selectedIds.delete(id);
  }

  const count = state.selectedIds.size;
  const bulkBar = document.getElementById('bulk-bar');
  const master = document.getElementById('select-all-checkbox');
  if (!bulkBar || !master) return;
  bulkBar.hidden = count === 0;
  document.getElementById('bulk-count').textContent = `Выбрано: ${count}`;
  if (visibleOps.length === 0) {
    master.checked = false;
    master.indeterminate = false;
  } else if (count === 0) {
    master.checked = false;
    master.indeterminate = false;
  } else if (count === visibleOps.length) {
    master.checked = true;
    master.indeterminate = false;
  } else {
    master.checked = false;
    master.indeterminate = true;
  }
}

/* ==========================================================================
   10. Аналитика (Donut, Bar chart, Топ категорий)
   ========================================================================== */
function showChartTooltip(html, x, y) {
  const tt = document.getElementById('chart-tooltip');
  tt.innerHTML = html;
  tt.hidden = false;
  const pad = 12;
  const rect = tt.getBoundingClientRect();
  const left = Math.min(window.innerWidth - rect.width - pad, x + pad);
  const top = Math.max(pad, y - rect.height - pad);
  tt.style.left = `${left}px`;
  tt.style.top = `${top}px`;
}

function hideChartTooltip() {
  document.getElementById('chart-tooltip').hidden = true;
}

function renderDonut(filteredOps) {
  const container = document.getElementById('donut-container');
  if (!container) return;
  const expenses = filteredOps.filter((op) => op.type === 'expense');
  if (expenses.length === 0) {
    container.innerHTML = '<p style="color:var(--ink-2);margin:12px 0;">Нет расходов за выбранный период</p>';
    return;
  }

  const byCat = new Map();
  let total = 0;
  for (const op of expenses) {
    byCat.set(op.category, (byCat.get(op.category) || 0) + op.amountMinor);
    total += op.amountMinor;
  }

  const sorted = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const slices = sorted.slice(0, 7).map(([name, val], i) => ({
    name,
    val,
    color: CHART_PALETTE[i],
  }));

  if (sorted.length > 7) {
    const restVal = sorted.slice(7).reduce((acc, [, v]) => acc + v, 0);
    slices.push({ name: 'Остальные', val: restVal, color: CHART_PALETTE[7] });
  }

  const size = 250;
  const cx = size / 2;
  const cy = size / 2;
  const r = 74;
  const strokeW = 28;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  let circlesSvg = '';
  let labelsSvg = '';

  slices.forEach((s, idx) => {
    const pct = (s.val / total) * 100;
    const dash = (s.val / total) * circ;
    const gap = Math.max(0, circ - dash);
    const startAngle = (offset / circ) * 2 * Math.PI - Math.PI / 2;
    const midAngle = startAngle + ((dash / circ) * 2 * Math.PI) / 2;

    circlesSvg += `
      <circle class="donut-slice"
        data-idx="${idx}"
        cx="${cx}" cy="${cy}" r="${r}"
        fill="none" stroke="${s.color}" stroke-width="${strokeW}"
        stroke-dasharray="${dash} ${gap}"
        stroke-dashoffset="${-offset}"
        transform="rotate(-90 ${cx} ${cy})"
      />
    `;

    if (pct >= 4) {
      const lx = cx + Math.cos(midAngle) * (r + 28);
      const ly = cy + Math.sin(midAngle) * (r + 28);
      labelsSvg += `
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}"
          text-anchor="middle" dominant-baseline="central"
          fill="var(--ink-1)" font-size="11" font-weight="600">${Math.round(pct)}%</text>
      `;
    }
    offset += dash;
  });

  const totalFormatted = formatMoney(total, state.settings.currency);
  const legendHtml = slices
    .map((s) => {
      const pct = Math.round((s.val / total) * 100);
      return `
        <div class="legend-item">
          <span class="legend-dot" style="background:${s.color}"></span>
          <span class="legend-name" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</span>
          <span class="legend-amount">${escapeHtml(formatMoney(s.val, state.settings.currency))}</span>
          <span class="legend-pct">${pct}%</span>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="donut-svg-wrap">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Диаграмма расходов по категориям">
        ${circlesSvg}
        ${labelsSvg}
        <text x="${cx}" y="${cy - 8}" text-anchor="middle" fill="var(--ink-2)" font-size="11">Расходы</text>
        <text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="var(--ink-0)" font-size="15" font-weight="700" class="tabular-nums">${escapeHtml(totalFormatted)}</text>
      </svg>
    </div>
    <div class="donut-legend">${legendHtml}</div>
  `;

  container.querySelectorAll('.donut-slice').forEach((el) => {
    const s = slices[Number(el.dataset.idx)];
    const pct = Math.round((s.val / total) * 100);
    el.addEventListener('mouseenter', (e) => {
      el.style.strokeWidth = `${strokeW + 4}`;
      showChartTooltip(
        `<strong>${escapeHtml(s.name)}</strong><br>${escapeHtml(formatMoney(s.val, state.settings.currency))} (${pct}%)`,
        e.clientX,
        e.clientY
      );
    });
    el.addEventListener('mousemove', (e) => {
      showChartTooltip(
        `<strong>${escapeHtml(s.name)}</strong><br>${escapeHtml(formatMoney(s.val, state.settings.currency))} (${pct}%)`,
        e.clientX,
        e.clientY
      );
    });
    el.addEventListener('mouseleave', () => {
      el.style.strokeWidth = `${strokeW}`;
      hideChartTooltip();
    });
  });
}

function renderBarChart() {
  const container = document.getElementById('barchart-container');
  if (!container) return;
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ ym, label: formatShortMonth(ym), income: 0, expense: 0 });
  }

  const byYm = new Map(months.map((m) => [m.ym, m]));
  for (const op of state.operations) {
    const entry = byYm.get(op.date.slice(0, 7));
    if (entry) {
      if (op.type === 'income') entry.income += op.amountMinor;
      else entry.expense += op.amountMinor;
    }
  }

  const maxVal = Math.max(100, ...months.flatMap((m) => [m.income, m.expense]));
  const w = 520;
  const h = 230;
  const padTop = 28;
  const padBottom = 32;
  const chartH = h - padTop - padBottom;
  const colGroupW = w / 6;
  const barW = 22;

  const groupsSvg = months
    .map((m, i) => {
      const gx = i * colGroupW + colGroupW / 2;
      const incH = (m.income / maxVal) * chartH;
      const expH = (m.expense / maxVal) * chartH;
      const incY = padTop + chartH - incH;
      const expY = padTop + chartH - expH;
      const incShort = m.income > 0 ? Math.round(m.income / 100000) + 'к' : '';
      const expShort = m.expense > 0 ? Math.round(m.expense / 100000) + 'к' : '';
      const isSelected = state.filters.month === m.ym;

      return `
        <g class="bar-month-group" data-ym="${m.ym}" tabindex="0" role="button" aria-label="Фильтр за ${escapeHtml(formatMonthLabel(m.ym))}">
          <rect x="${gx - colGroupW / 2 + 4}" y="4" width="${colGroupW - 8}" height="${h - 8}" rx="8"
            fill="${isSelected ? 'rgba(77,124,254,.12)' : 'transparent'}" />
          <rect x="${gx - barW - 2}" y="${incY}" width="${barW}" height="${Math.max(2, incH)}" rx="5" fill="var(--income)" />
          <rect x="${gx + 2}" y="${expY}" width="${barW}" height="${Math.max(2, expH)}" rx="5" fill="var(--expense)" />
          ${incShort ? `<text x="${gx - barW / 2 - 2}" y="${incY - 6}" text-anchor="middle" fill="var(--income)" font-size="10" font-weight="600">${incShort}</text>` : ''}
          ${expShort ? `<text x="${gx + barW / 2 + 2}" y="${expY - 6}" text-anchor="middle" fill="var(--expense)" font-size="10" font-weight="600">${expShort}</text>` : ''}
          <text class="bar-month-label" x="${gx}" y="${h - 10}" text-anchor="middle" fill="${isSelected ? 'var(--blue)' : 'var(--ink-1)'}" font-size="12" font-weight="${isSelected ? '700' : '500'}">${escapeHtml(m.label)}</text>
        </g>
      `;
    })
    .join('');

  container.innerHTML = `
    <svg width="100%" viewBox="0 0 ${w} ${h}" style="min-width:360px;display:block" role="img" aria-label="Доходы и расходы за 6 месяцев">
      <line x1="8" y1="${padTop + chartH}" x2="${w - 8}" y2="${padTop + chartH}" stroke="var(--line)" stroke-width="1"/>
      ${groupsSvg}
    </svg>
  `;

  container.querySelectorAll('.bar-month-group').forEach((grp) => {
    const m = byYm.get(grp.dataset.ym);
    const tipHtml = `<strong>${escapeHtml(formatMonthLabel(m.ym))}</strong><br>Доходы: ${escapeHtml(formatMoney(m.income, state.settings.currency))}<br>Расходы: ${escapeHtml(formatMoney(m.expense, state.settings.currency))}`;
    grp.addEventListener('mouseenter', (e) => showChartTooltip(tipHtml, e.clientX, e.clientY));
    grp.addEventListener('mousemove', (e) => showChartTooltip(tipHtml, e.clientX, e.clientY));
    grp.addEventListener('mouseleave', hideChartTooltip);
    grp.addEventListener('click', () => {
      state.filters.month = state.filters.month === m.ym ? 'all' : m.ym;
      state.activeViewId = null;
      const opsSection = document.getElementById('operations');
      if (opsSection) {
        renderAll();
        opsSection.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      } else {
        window.location.href = 'transactions.html?month=' + encodeURIComponent(state.filters.month);
      }
    });
    grp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        grp.click();
      }
    });
  });
}

function renderTopCategories(filteredOps) {
  const container = document.getElementById('top-categories-container');
  if (!container) return;
  const expenses = filteredOps.filter((op) => op.type === 'expense');
  if (expenses.length === 0) {
    container.innerHTML = '<p style="color:var(--ink-2);margin:0;">Нет расходов за выбранный период</p>';
    return;
  }

  const byCat = new Map();
  let total = 0;
  for (const op of expenses) {
    byCat.set(op.category, (byCat.get(op.category) || 0) + op.amountMinor);
    total += op.amountMinor;
  }
  const top5 = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  container.innerHTML = top5
    .map(([name, val], i) => {
      const pct = Math.round((val / total) * 100);
      const color = CHART_PALETTE[i];
      const icon = getCategoryIcon('expense', name);
      return `
        <div class="top-cat-item">
          <div class="top-cat-head">
            <span class="top-cat-name">
              <svg class="icon" width="16" height="16" style="color:${color}"><use href="#icon-${icon}"/></svg>
              <span>${escapeHtml(name)}</span>
            </span>
            <span class="top-cat-amount">${escapeHtml(formatMoney(val, state.settings.currency))}</span>
          </div>
          <div class="top-cat-bar">
            <div class="top-cat-bar-fill" style="width:${pct}%;background:${color}"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderViewsBar() {
  const listEl = document.getElementById('views-list');
  if (!listEl) return;
  listEl.innerHTML = '';

  state.views.forEach((view, idx) => {
    const chip = document.createElement('div');
    chip.className = `chip${state.activeViewId === view.id ? ' is-active' : ''}`;
    chip.setAttribute('role', 'listitem');
    chip.draggable = true;
    chip.dataset.id = view.id;

    chip.innerHTML = `
      <span class="chip-grip" aria-hidden="true"><svg class="icon" width="12" height="12"><use href="#icon-grip"/></svg></span>
      <button type="button" class="chip-btn" data-action="apply" title="Применить представление">${escapeHtml(view.name)}</button>
      ${idx > 0 ? '<button type="button" class="chip-icon-action" data-action="move-left" aria-label="Сдвинуть влево"><svg class="icon" width="12" height="12"><use href="#icon-arrow-left"/></svg></button>' : ''}
      ${idx < state.views.length - 1 ? '<button type="button" class="chip-icon-action" data-action="move-right" aria-label="Сдвинуть вправо"><svg class="icon" width="12" height="12"><use href="#icon-arrow-right"/></svg></button>' : ''}
      <button type="button" class="chip-icon-action" data-action="delete" aria-label="Удалить представление"><svg class="icon" width="12" height="12"><use href="#icon-x"/></svg></button>
    `;

    chip.addEventListener('dragstart', (e) => {
      chip.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', view.id);
    });
    chip.addEventListener('dragend', () => chip.classList.remove('is-dragging'));
    chip.addEventListener('dragover', (e) => e.preventDefault());
    chip.addEventListener('drop', (e) => {
      e.preventDefault();
      const draggedId = e.dataTransfer.getData('text/plain');
      if (!draggedId || draggedId === view.id) return;
      const fromIdx = state.views.findIndex((v) => v.id === draggedId);
      const toIdx = state.views.findIndex((v) => v.id === view.id);
      if (fromIdx === -1 || toIdx === -1) return;
      const [moved] = state.views.splice(fromIdx, 1);
      state.views.splice(toIdx, 0, moved);
      persistViews();
      api.sync('PUT', '/views/reorder', { orderedIds: state.views.map((v) => v.id) });
      renderViewsBar();
    });

    listEl.appendChild(chip);
  });
}

function updateFooterMeta() {
  const countEl = document.getElementById('footer-op-count');
  const savedEl = document.getElementById('footer-last-saved');
  if (countEl) countEl.textContent = `${state.operations.length} операций`;
  if (savedEl) savedEl.textContent =
    storage.lastSavedAt ? `последнее сохранение: ${formatTime(storage.lastSavedAt)}` : 'последнее сохранение: только что';
}

function renderAll() {
  applyThemeAndCurrency();
  renderFilterSelects();
  const filteredOps = getFilteredOperations();
  renderOverview(filteredOps);
  renderLedger(filteredOps);
  renderDonut(filteredOps);
  renderBarChart();
  renderTopCategories(filteredOps);
  renderViewsBar();
  updateFooterMeta();
  refreshSidebarCurrencySymbol();
}

/* ==========================================================================
   11. Форма операции (общий конструктор для sidebar и drawer)
   ========================================================================== */
function buildOpForm(formEl, options = {}) {
  const { mode = 'add', op = null, onSuccess = null } = options;
  const initType = op ? op.type : 'expense';
  const initAmt = op ? (op.amountMinor / 100).toString().replace('.', ',') : '';
  const initDate = op ? op.date : todayYMD();
  const initComment = op ? (op.comment || '') : '';
  const submitText = mode === 'edit' ? 'Сохранить изменения' : (initType === 'income' ? 'Добавить доход' : 'Добавить расход');
  const currSym = (CURRENCIES[state.settings.currency] || CURRENCIES.RUB).symbol;

  formEl.innerHTML = `
    <div class="form-field">
      <span class="field-label">Тип операции</span>
      <div class="segmented" role="group" aria-label="Тип операции">
        <button type="button" class="seg-btn ${initType === 'expense' ? 'is-active' : ''}" data-op-type="expense" aria-pressed="${initType === 'expense'}">Расход</button>
        <button type="button" class="seg-btn ${initType === 'income' ? 'is-active' : ''}" data-op-type="income" aria-pressed="${initType === 'income'}">Доход</button>
      </div>
    </div>

    <div class="form-field">
      <label class="field-label" for="${formEl.id}-amount">Сумма</label>
      <div class="amount-input-wrap">
        <input id="${formEl.id}-amount" name="amount" type="text" inputmode="decimal" class="input-control amount-input" placeholder="0" value="${escapeHtml(initAmt)}" autocomplete="off">
        <span class="amount-currency">${escapeHtml(currSym)}</span>
      </div>
      <span class="field-error" data-error-for="amount" hidden></span>
    </div>

    <div class="form-field">
      <label class="field-label" for="${formEl.id}-category">Категория</label>
      <div class="category-select-wrap">
        <span class="category-select-icon ${initType === 'income' ? 'category-select-icon--income' : ''}" aria-hidden="true">
          <svg class="icon" width="18" height="18"><use href="#icon-${getCategoryIcon(initType, op ? op.category : CATEGORIES[initType][0].name)}"/></svg>
        </span>
        <select id="${formEl.id}-category" name="category" class="select-control"></select>
      </div>
      <span class="field-error" data-error-for="category" hidden></span>
    </div>

    <div class="form-field">
      <label class="field-label" for="${formEl.id}-date">Дата</label>
      <input id="${formEl.id}-date" name="date" type="date" class="input-control" value="${escapeHtml(initDate)}" max="${maxAllowedDateYMD()}" required>
      <span class="field-error" data-error-for="date" hidden></span>
    </div>

    <div class="form-field">
      <label class="field-label" for="${formEl.id}-comment">
        <span>Комментарий</span>
        <span class="field-counter">${initComment.length}/200</span>
      </label>
      <input id="${formEl.id}-comment" name="comment" type="text" maxlength="200" class="input-control" placeholder="Необязательно" value="${escapeHtml(initComment)}">
    </div>

    <button type="submit" class="btn btn-submit btn-submit--${initType}">${submitText}</button>
  `;

  let currentType = initType;
  const amountInput = formEl.querySelector('[name="amount"]');
  const catSelect = formEl.querySelector('[name="category"]');
  const dateInput = formEl.querySelector('[name="date"]');
  const commentInput = formEl.querySelector('[name="comment"]');
  const counterEl = formEl.querySelector('.field-counter');
  const submitBtn = formEl.querySelector('.btn-submit');
  const catIconWrap = formEl.querySelector('.category-select-icon');

  function populateCategories(selectedName) {
    const list = CATEGORIES[currentType];
    catSelect.innerHTML = '';
    for (const c of list) {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.name;
      catSelect.appendChild(opt);
    }
    if (selectedName && list.some((c) => c.name === selectedName)) {
      catSelect.value = selectedName;
    } else if (list.length > 0) {
      catSelect.value = list[0].name;
    }
    updateCatIcon();
  }

  function updateCatIcon() {
    const icon = getCategoryIcon(currentType, catSelect.value);
    catIconWrap.className = `category-select-icon ${currentType === 'income' ? 'category-select-icon--income' : ''}`;
    catIconWrap.innerHTML = `<svg class="icon" width="18" height="18"><use href="#icon-${icon}"/></svg>`;
  }

  function setType(newType) {
    currentType = newType;
    formEl.querySelectorAll('[data-op-type]').forEach((b) => {
      const active = b.dataset.opType === newType;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    populateCategories(null);
    if (mode !== 'edit') {
      submitBtn.textContent = newType === 'income' ? 'Добавить доход' : 'Добавить расход';
    }
    submitBtn.className = `btn btn-submit btn-submit--${newType}`;
  }

  populateCategories(op ? op.category : null);

  formEl.querySelectorAll('[data-op-type]').forEach((btn) => {
    btn.addEventListener('click', () => setType(btn.dataset.opType));
  });
  catSelect.addEventListener('change', updateCatIcon);
  commentInput.addEventListener('input', () => {
    counterEl.textContent = `${commentInput.value.length}/200`;
  });

  function clearErrors() {
    formEl.querySelectorAll('.field-error').forEach((e) => {
      e.hidden = true;
      e.textContent = '';
    });
    formEl.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
  }

  function setError(fieldName, msg) {
    const input = formEl.querySelector(`[name="${fieldName}"]`);
    const errEl = formEl.querySelector(`[data-error-for="${fieldName}"]`);
    if (input) input.setAttribute('aria-invalid', 'true');
    if (errEl) {
      errEl.textContent = msg;
      errEl.hidden = false;
    }
    return input;
  }

  formEl.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      formEl.requestSubmit();
    }
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors();

    let firstInvalid = null;
    const rawAmt = amountInput.value.trim().replace(/\s+/g, '').replace(',', '.');
    let amountMinor = 0;

    if (!rawAmt) {
      firstInvalid = firstInvalid || setError('amount', 'Введите сумму');
    } else if (!/^-?\d+(\.\d+)?$/.test(rawAmt)) {
      firstInvalid = firstInvalid || setError('amount', 'Сумма должна быть больше нуля');
    } else {
      const num = Number(rawAmt);
      if (!Number.isFinite(num) || num <= 0) {
        firstInvalid = firstInvalid || setError('amount', 'Сумма должна быть больше нуля');
      } else if (num > 999999999) {
        firstInvalid = firstInvalid || setError('amount', 'Слишком большая сумма');
      } else {
        amountMinor = Math.round(num * 100);
      }
    }

    if (!catSelect.value) {
      firstInvalid = firstInvalid || setError('category', 'Выберите категорию');
    }

    const dateVal = dateInput.value;
    if (!dateVal || !/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      firstInvalid = firstInvalid || setError('date', 'Укажите дату операции');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const commentVal = commentInput.value.trim().slice(0, 200);
    const nowTs = Date.now();

    if (mode === 'edit' && op) {
      op.type = currentType;
      op.amountMinor = amountMinor;
      op.category = catSelect.value;
      op.date = dateVal;
      op.comment = commentVal;
      op.updatedAt = nowTs;
      persistOperations();
      api.sync('PUT', `/operations/${encodeURIComponent(op.id)}`, op);
      renderAll();
      showToast(`Операция обновлена: ${formatMoney(amountMinor, state.settings.currency, { signed: true, type: currentType })}`, 'success');
      if (onSuccess) onSuccess(op);
    } else {
      const newOp = {
        id: generateId(),
        type: currentType,
        amountMinor,
        category: catSelect.value,
        date: dateVal,
        comment: commentVal,
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      state.operations.push(newOp);
      state.lastAddedId = newOp.id;
      persistOperations();
      api.sync('POST', '/operations', newOp);
      renderAll();

      const label = currentType === 'income' ? 'Доход добавлен' : 'Расход добавлен';
      const amtText = formatMoney(amountMinor, state.settings.currency, { signed: true, type: currentType });
      showToast(`${label}: ${amtText} · ${newOp.category}`, 'success');

      amountInput.value = '';
      commentInput.value = '';
      counterEl.textContent = '0/200';
      amountInput.focus();
      if (onSuccess) onSuccess(newOp);
    }
  });
}

function refreshSidebarCurrencySymbol() {
  const sym = (CURRENCIES[state.settings.currency] || CURRENCIES.RUB).symbol;
  document.querySelectorAll('.amount-currency').forEach((el) => {
    el.textContent = sym;
  });
}

/* ==========================================================================
   12. CRUD: Удаление с Undo, Дублирование, Bulk
   ========================================================================== */
function deleteOperations(ids) {
  const idSet = new Set(ids);
  const removed = state.operations.filter((op) => idSet.has(op.id));
  if (removed.length === 0) return;

  state.operations = state.operations.filter((op) => !idSet.has(op.id));
  for (const id of idSet) state.selectedIds.delete(id);
  persistOperations();
  if (removed.length === 1) {
    api.sync('DELETE', `/operations/${encodeURIComponent(removed[0].id)}`);
  } else {
    api.sync('POST', '/operations/bulk-delete', { ids: removed.map((o) => o.id) });
  }
  renderAll();

  state.undoPayload = removed;
  showToast(`Удалено операций: ${removed.length}`, 'info', {
    duration: 6000,
    undoAction: () => {
      if (!state.undoPayload) return;
      const toRestore = state.undoPayload;
      state.operations.push(...toRestore);
      state.undoPayload = null;
      persistOperations();
      api.sync('POST', '/operations/restore', { operations: toRestore });
      renderAll();
      showToast('Удаление отменено', 'success');
    },
  });
}

function duplicateOperation(id) {
  const orig = state.operations.find((op) => op.id === id);
  if (!orig) return;
  const nowTs = Date.now();
  const copy = {
    ...orig,
    id: generateId(),
    date: todayYMD(),
    createdAt: nowTs,
    updatedAt: nowTs,
  };
  state.operations.push(copy);
  state.lastAddedId = copy.id;
  persistOperations();
  api.sync('POST', '/operations', copy);
  renderAll();
  showToast(`Операция продублирована: ${orig.category}`, 'success');
}

/* ==========================================================================
   13. Drawer и Modals (с focus-trap и возвратом фокуса)
   ========================================================================== */
function getFocusable(container) {
  return [...container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => !el.hidden && el.offsetParent !== null);
}

function trapFocus(container, e) {
  if (e.key !== 'Tab') return;
  const focusables = getFocusable(container);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function openDrawer(mode, opId = null, opener = document.activeElement) {
  state.drawer = { open: true, mode, opId, opener };
  const drawer = document.getElementById('drawer');
  const scrim = document.getElementById('drawer-scrim');
  const titleEl = document.getElementById('drawer-title');
  const bodyEl = document.getElementById('drawer-body');

  scrim.hidden = false;
  drawer.hidden = false;

  if (mode === 'add') {
    titleEl.textContent = 'Новая операция';
    bodyEl.innerHTML = '<form id="drawer-op-form" class="op-form" novalidate></form>';
    buildOpForm(document.getElementById('drawer-op-form'), {
      mode: 'add',
      onSuccess: () => closeDrawer(),
    });
    const amt = bodyEl.querySelector('[name="amount"]');
    if (amt) amt.focus();
  } else if (mode === 'edit') {
    const op = state.operations.find((o) => o.id === opId);
    if (!op) return closeDrawer();
    titleEl.textContent = 'Редактировать операцию';
    bodyEl.innerHTML = '<form id="drawer-op-form" class="op-form" novalidate></form>';
    buildOpForm(document.getElementById('drawer-op-form'), {
      mode: 'edit',
      op,
      onSuccess: () => closeDrawer(),
    });
    const amt = bodyEl.querySelector('[name="amount"]');
    if (amt) amt.focus();
  } else if (mode === 'details') {
    const op = state.operations.find((o) => o.id === opId);
    if (!op) return closeDrawer();
    titleEl.textContent = 'Детали операции';
    const icon = getCategoryIcon(op.type, op.category);
    const amtText = formatMoney(op.amountMinor, state.settings.currency, { signed: true, type: op.type });
    const typeLabel = op.type === 'income' ? 'Доход' : 'Расход';

    bodyEl.innerHTML = `
      <span class="type-pill type-pill--${op.type}">${typeLabel}</span>
      <div class="detail-amount tabular-nums amount-${op.type}">${escapeHtml(amtText)}</div>
      <div class="detail-meta-list">
        <div class="detail-meta-row">
          <span class="detail-meta-key">Категория</span>
          <span class="detail-meta-val cat-cell">
            <svg class="icon" width="16" height="16"><use href="#icon-${icon}"/></svg>
            ${escapeHtml(op.category)}
          </span>
        </div>
        <div class="detail-meta-row">
          <span class="detail-meta-key">Дата</span>
          <span class="detail-meta-val">${escapeHtml(formatFullDate(op.date))}</span>
        </div>
        <div class="detail-meta-row">
          <span class="detail-meta-key">Комментарий</span>
          <span class="detail-meta-val">${op.comment ? escapeHtml(op.comment) : '—'}</span>
        </div>
      </div>
      <div class="detail-timestamps">
        Создано: ${escapeHtml(formatTime(op.createdAt))} · Изменено: ${escapeHtml(formatTime(op.updatedAt))}
      </div>
      <div class="detail-actions">
        <button type="button" class="btn btn-primary" id="drawer-edit-btn">Редактировать</button>
        <button type="button" class="btn btn-ghost" id="drawer-dup-btn">Дублировать</button>
        <button type="button" class="btn btn-danger" id="drawer-del-btn">Удалить</button>
      </div>
    `;

    document.getElementById('drawer-edit-btn').addEventListener('click', () => openDrawer('edit', op.id, state.drawer.opener));
    document.getElementById('drawer-dup-btn').addEventListener('click', () => {
      duplicateOperation(op.id);
      closeDrawer();
    });
    document.getElementById('drawer-del-btn').addEventListener('click', () => {
      closeDrawer();
      deleteOperations([op.id]);
    });
    document.getElementById('drawer-close-btn').focus();
  }
}

function closeDrawer() {
  if (!state.drawer.open) return;
  document.getElementById('drawer').hidden = true;
  document.getElementById('drawer-scrim').hidden = true;
  const opener = state.drawer.opener;
  state.drawer = { open: false, mode: null, opId: null, opener: null };
  if (opener && typeof opener.focus === 'function') opener.focus();
}

function openConfirmModal(title, message, okLabel, onConfirm, opener = document.activeElement) {
  state.modal = { open: true, type: 'confirm', opener, onConfirm };
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  document.getElementById('confirm-ok-btn').textContent = okLabel;
  document.getElementById('modal-scrim').hidden = false;
  document.getElementById('confirm-modal').hidden = false;
  document.getElementById('confirm-cancel-btn').focus();
}

function openImportModal(ops, opener = document.activeElement) {
  state.pendingImportOps = ops;
  state.modal = { open: true, type: 'import', opener, onConfirm: null };
  document.getElementById('import-summary').textContent = `Найдено операций: ${ops.length}. Выберите способ импорта:`;
  document.getElementById('modal-scrim').hidden = false;
  document.getElementById('import-modal').hidden = false;
  document.getElementById('import-merge-btn').focus();
}

function closeModal() {
  if (!state.modal.open) return;
  document.getElementById('confirm-modal').hidden = true;
  document.getElementById('import-modal').hidden = true;
  document.getElementById('modal-scrim').hidden = true;
  const opener = state.modal.opener;
  state.modal = { open: false, type: null, opener: null, onConfirm: null };
  state.pendingImportOps = null;
  if (opener && typeof opener.focus === 'function') opener.focus();
}

function focusOrOpenAddForm() {
  const sidebarForm = document.getElementById('sidebar-op-form');
  if (isMobileLayout() || !sidebarForm) {
    openDrawer('add');
  } else {
    const amt = sidebarForm.querySelector('[name="amount"]');
    if (amt) {
      amt.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      amt.focus();
    }
  }
}

/* ==========================================================================
   14. Экспорт / Импорт
   ========================================================================== */
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportJSON() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    operations: state.operations,
    views: state.views,
    settings: state.settings,
  };
  downloadFile(`finance-backup-${todayYMD()}.json`, JSON.stringify(payload, null, 2), 'application/json');
  showToast('Бэкап JSON экспортирован', 'success');
}

function exportCSV() {
  const ops = sortOperations(getFilteredOperations());
  const header = 'Дата;Тип;Категория;Сумма;Комментарий';
  const rows = ops.map((op) => {
    const typeRu = op.type === 'income' ? 'Доход' : 'Расход';
    const amt = (op.amountMinor / 100).toFixed(2).replace('.', ',');
    const safeComment = `"${(op.comment || '').replace(/"/g, '""')}"`;
    return `${op.date};${typeRu};${op.category};${amt};${safeComment}`;
  });
  const csv = '\uFEFF' + [header, ...rows].join('\r\n');
  downloadFile(`finance-export-${todayYMD()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('CSV экспортирован', 'success');
}

function validateImportedOp(op) {
  if (!op || typeof op !== 'object') return false;
  if (typeof op.id !== 'string' || !op.id) return false;
  if (op.type !== 'income' && op.type !== 'expense') return false;
  if (!Number.isInteger(op.amountMinor) || op.amountMinor <= 0) return false;
  if (typeof op.category !== 'string' || !op.category) return false;
  if (typeof op.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(op.date)) return false;
  return true;
}

function handleImportFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || typeof data !== 'object' || !Array.isArray(data.operations)) {
        throw new Error('Invalid schema');
      }
      if (!data.operations.every(validateImportedOp)) {
        throw new Error('Invalid operation item');
      }
      openImportModal(data.operations);
    } catch {
      showToast('Не удалось прочитать файл: ожидался JSON бэкапа', 'danger');
    }
  };
  reader.onerror = () => {
    showToast('Не удалось прочитать файл: ожидался JSON бэкапа', 'danger');
  };
  reader.readAsText(file);
}

/* ==========================================================================
   15. Фильтры и события
   ========================================================================== */
function resetFilters() {
  state.filters = { ...DEFAULT_FILTERS };
  state.activeViewId = null;
  const searchInput = document.getElementById('filter-search');
  if (searchInput) searchInput.value = '';
  renderAll();
}

function setupEventListeners() {
  // Сайдбар-форма
  const sidebarForm = document.getElementById('sidebar-op-form');
  if (sidebarForm) buildOpForm(sidebarForm, { mode: 'add' });

  // Кнопки добавления
  const headerAdd = document.getElementById('header-add-btn');
  if (headerAdd) headerAdd.addEventListener('click', focusOrOpenAddForm);
  const fabAdd = document.getElementById('fab-add-btn');
  if (fabAdd) fabAdd.addEventListener('click', () => openDrawer('add'));

  // Тема и валюта
  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) themeToggle.addEventListener('click', () => {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    persistSettings();
    renderAll();
  });

  const currencySelect = document.getElementById('currency-select');
  if (currencySelect) currencySelect.addEventListener('change', (e) => {
    state.settings.currency = e.target.value;
    persistSettings();
    renderAll();
  });

  // Dropdown экспорта
  const exportBtn = document.getElementById('export-dropdown-btn');
  const exportMenu = document.getElementById('export-dropdown-menu');
  if (exportBtn && exportMenu) {
    exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = exportMenu.hidden;
    exportMenu.hidden = !open;
      exportBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', () => {
      if (!exportMenu.hidden) {
        exportMenu.hidden = true;
        exportBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.querySelectorAll('[data-export]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.export === 'json') exportJSON();
      else exportCSV();
      if (exportMenu && exportBtn) {
        exportMenu.hidden = true;
        exportBtn.setAttribute('aria-expanded', 'false');
      }
    });
  });

  // Импорт
  const fileInput = document.getElementById('import-file-input');
  const headerImport = document.getElementById('header-import-btn');
  const footerImport = document.getElementById('footer-import-btn');
  if (headerImport && fileInput) headerImport.addEventListener('click', () => fileInput.click());
  if (footerImport && fileInput) footerImport.addEventListener('click', () => fileInput.click());
  if (fileInput) fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) {
      handleImportFile(fileInput.files[0]);
      fileInput.value = '';
    }
  });

  // Сброс демо-данных
  const resetDemoBtn = document.getElementById('reset-demo-btn');
  if (resetDemoBtn) resetDemoBtn.addEventListener('click', (e) => {
    openConfirmModal(
      'Сбросить демо-данные?',
      'Текущие операции будут удалены и заменены исходным набором демо-данных.',
      'Сбросить',
      async () => {
        if (api.connected) {
          try {
            const res = await api.request('POST', '/demo/reset');
            if (res && Array.isArray(res.operations)) {
              state.operations = res.operations;
            } else {
              state.operations = buildSeedOperations();
            }
          } catch (err) {
            showToast(err.message || 'Ошибка сброса демо-данных на сервере', 'danger');
            return;
          }
        } else {
          state.operations = buildSeedOperations();
        }
        state.selectedIds.clear();
        persistOperations();
        storage.writeRaw(STORAGE_KEYS.seeded, '1');
        renderAll();
        showToast('Демо-данные восстановлены', 'success');
      },
      e.currentTarget
    );
  });

  // Поиск (debounce 200ms)
  let searchTimer = null;
  const searchInput = document.getElementById('filter-search');
  if (searchInput) {
    searchInput.value = state.filters.query || '';
    searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const val = e.target.value;
    searchTimer = setTimeout(() => {
      state.filters.query = val;
      state.activeViewId = null;
      renderAll();
    }, 200);
    });
  }

  // Сегмент-фильтр типа
  const filterTypeGroup = document.getElementById('filter-type-group');
  if (filterTypeGroup) filterTypeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-type]');
    if (!btn) return;
    state.filters.type = btn.dataset.type;
    state.activeViewId = null;
    renderAll();
  });

  const filterCategory = document.getElementById('filter-category');
  if (filterCategory) filterCategory.addEventListener('change', (e) => {
    state.filters.category = e.target.value;
    state.activeViewId = null;
    renderAll();
  });

  const filterMonth = document.getElementById('filter-month');
  if (filterMonth) filterMonth.addEventListener('change', (e) => {
    state.filters.month = e.target.value;
    state.activeViewId = null;
    renderAll();
  });

  const resetFiltersBtn = document.getElementById('reset-filters-btn');
  if (resetFiltersBtn) resetFiltersBtn.addEventListener('click', resetFilters);

  // Сортировка
  document.querySelectorAll('.sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sort;
      if (state.sort.key === key) {
        state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sort.key = key;
        state.sort.dir = 'desc';
      }
      renderLedger(getFilteredOperations());
    });
  });

  // Делегирование на таблицу
  const ledgerTbody = document.getElementById('ledger-tbody');
  if (ledgerTbody) ledgerTbody.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const id = actionBtn.dataset.id;
      const action = actionBtn.dataset.action;
      if (action === 'edit') openDrawer('edit', id, actionBtn);
      else if (action === 'duplicate') duplicateOperation(id);
      else if (action === 'delete') {
        const tr = actionBtn.closest('tr');
        if (tr && !prefersReducedMotion()) {
          tr.classList.add('is-removing');
          setTimeout(() => deleteOperations([id]), 180);
        } else {
          deleteOperations([id]);
        }
      }
      return;
    }

    if (e.target.closest('.checkbox-wrap')) return;
    const tr = e.target.closest('.ledger-row');
    if (tr) openDrawer('details', tr.dataset.id, tr);
  });

  if (ledgerTbody) ledgerTbody.addEventListener('change', (e) => {
    if (!e.target.classList.contains('row-checkbox')) return;
    const id = e.target.dataset.id;
    if (e.target.checked) state.selectedIds.add(id);
    else state.selectedIds.delete(id);
    updateBulkUI(sortOperations(getFilteredOperations()));
  });

  const selectAllCb = document.getElementById('select-all-checkbox');
  if (selectAllCb) selectAllCb.addEventListener('change', (e) => {
    const visible = getFilteredOperations();
    if (e.target.checked) {
      visible.forEach((op) => state.selectedIds.add(op.id));
    } else {
      state.selectedIds.clear();
    }
    renderLedger(visible);
  });

  const bulkClear = document.getElementById('bulk-clear-btn');
  if (bulkClear) bulkClear.addEventListener('click', () => {
    state.selectedIds.clear();
    renderLedger(getFilteredOperations());
  });

  const bulkDelete = document.getElementById('bulk-delete-btn');
  if (bulkDelete) bulkDelete.addEventListener('click', (e) => {
    const ids = [...state.selectedIds];
    if (ids.length === 0) return;
    openConfirmModal(
      'Удалить выбранные операции?',
      `Удалить ${ids.length} операций? Действие можно отменить в течение 6 секунд.`,
      'Удалить',
      () => deleteOperations(ids),
      e.currentTarget
    );
  });

  // Сохранённые представления
  const addViewBtn = document.getElementById('add-view-btn');
  const addViewForm = document.getElementById('add-view-form');
  const viewNameInput = document.getElementById('view-name-input');
  const viewNameErr = document.getElementById('view-name-error');

  if (addViewBtn && addViewForm && viewNameInput && viewNameErr) addViewBtn.addEventListener('click', () => {
    addViewBtn.hidden = true;
    addViewForm.hidden = false;
    viewNameInput.value = '';
    viewNameErr.hidden = true;
    viewNameInput.removeAttribute('aria-invalid');
    viewNameInput.focus();
  });

  const cancelViewBtn = document.getElementById('cancel-view-btn');
  if (cancelViewBtn && addViewForm && addViewBtn) cancelViewBtn.addEventListener('click', () => {
    addViewForm.hidden = true;
    addViewBtn.hidden = false;
  });

  if (addViewForm && viewNameInput && viewNameErr && addViewBtn) addViewForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = viewNameInput.value.trim();
    if (!name) {
      viewNameErr.textContent = 'Введите название';
      viewNameErr.hidden = false;
      viewNameInput.setAttribute('aria-invalid', 'true');
      viewNameInput.focus();
      return;
    }
    if (state.views.some((v) => v.name.toLowerCase() === name.toLowerCase())) {
      viewNameErr.textContent = 'Вид с таким названием уже есть';
      viewNameErr.hidden = false;
      viewNameInput.setAttribute('aria-invalid', 'true');
      viewNameInput.focus();
      return;
    }

    const view = {
      id: generateId(),
      name,
      filters: { ...state.filters },
      sort: { ...state.sort },
      createdAt: Date.now(),
    };
    state.views.push(view);
    state.activeViewId = view.id;
    persistViews();
    api.sync('POST', '/views', view);
    addViewForm.hidden = true;
    addViewBtn.hidden = false;
    renderViewsBar();
    showToast(`Вид «${name}» сохранён`, 'success');
  });

  const viewsList = document.getElementById('views-list');
  if (viewsList) viewsList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    const chip = e.target.closest('.chip[data-id]');
    if (!btn || !chip) return;
    const id = chip.dataset.id;
    const idx = state.views.findIndex((v) => v.id === id);
    if (idx === -1) return;
    const action = btn.dataset.action;

    if (action === 'apply') {
      if (state.activeViewId === id) {
        resetFilters();
      } else {
        const v = state.views[idx];
        state.filters = { ...v.filters };
        state.sort = { ...v.sort };
        state.activeViewId = v.id;
        document.getElementById('filter-search').value = state.filters.query;
        renderAll();
      }
    } else if (action === 'move-left' && idx > 0) {
      [state.views[idx - 1], state.views[idx]] = [state.views[idx], state.views[idx - 1]];
      persistViews();
      api.sync('PUT', '/views/reorder', { orderedIds: state.views.map((v) => v.id) });
      renderViewsBar();
    } else if (action === 'move-right' && idx < state.views.length - 1) {
      [state.views[idx + 1], state.views[idx]] = [state.views[idx], state.views[idx + 1]];
      persistViews();
      api.sync('PUT', '/views/reorder', { orderedIds: state.views.map((v) => v.id) });
      renderViewsBar();
    } else if (action === 'delete') {
      const removedView = state.views.splice(idx, 1)[0];
      if (state.activeViewId === id) state.activeViewId = null;
      persistViews();
      api.sync('DELETE', `/views/${encodeURIComponent(removedView.id)}`);
      renderViewsBar();
      showToast(`Вид «${removedView.name}» удалён`, 'info', {
        duration: 6000,
        undoAction: async () => {
          state.views.splice(idx, 0, removedView);
          persistViews();
          renderViewsBar();
          if (api.connected) {
            await api.sync('POST', '/views', { ...removedView, position: idx });
            await api.sync('PUT', '/views/reorder', { orderedIds: state.views.map((v) => v.id) });
          }
        },
      });
    }
  });

  // Drawer & Modal закрытие
  const drawerClose = document.getElementById('drawer-close-btn');
  const drawerScrim = document.getElementById('drawer-scrim');
  if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
  if (drawerScrim) drawerScrim.addEventListener('click', closeDrawer);

  const confirmClose = document.getElementById('confirm-close-btn');
  const confirmCancel = document.getElementById('confirm-cancel-btn');
  const confirmOk = document.getElementById('confirm-ok-btn');
  if (confirmClose) confirmClose.addEventListener('click', closeModal);
  if (confirmCancel) confirmCancel.addEventListener('click', closeModal);
  if (confirmOk) confirmOk.addEventListener('click', () => {
    const fn = state.modal.onConfirm;
    closeModal();
    if (fn) fn();
  });

  const importClose = document.getElementById('import-close-btn');
  const importCancel = document.getElementById('import-cancel-btn');
  const modalScrim = document.getElementById('modal-scrim');
  if (importClose) importClose.addEventListener('click', closeModal);
  if (importCancel) importCancel.addEventListener('click', closeModal);
  if (modalScrim) modalScrim.addEventListener('click', closeModal);

  const importMerge = document.getElementById('import-merge-btn');
  if (importMerge) importMerge.addEventListener('click', () => {
    const incoming = state.pendingImportOps || [];
    const existingIds = new Set(state.operations.map((o) => o.id));
    let added = 0;
    for (const op of incoming) {
      if (!existingIds.has(op.id)) {
        state.operations.push(op);
        added++;
      }
    }
    closeModal();
    persistOperations();
    api.sync('POST', '/operations/import', { mode: 'merge', operations: incoming });
    renderAll();
    showToast(`Добавлено операций: ${added}`, 'success');
  });

  const importReplace = document.getElementById('import-replace-btn');
  if (importReplace) importReplace.addEventListener('click', () => {
    const incoming = state.pendingImportOps || [];
    closeModal();
    openConfirmModal(
      'Заменить все данные?',
      `Все текущие операции будут удалены и заменены на ${incoming.length} операций из файла.`,
      'Заменить',
      () => {
        state.operations = incoming;
        state.selectedIds.clear();
        persistOperations();
        api.sync('POST', '/operations/import', { mode: 'replace', operations: incoming });
        renderAll();
        showToast(`Импортировано операций: ${incoming.length}`, 'success');
      }
    );
  });

  // Клавиатура: Esc, focus-trap, N, /
  document.addEventListener('keydown', (e) => {
    if (state.modal.open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }
      const activeModal = document.getElementById(state.modal.type === 'confirm' ? 'confirm-modal' : 'import-modal');
      trapFocus(activeModal, e);
      return;
    }

    if (state.drawer.open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDrawer();
        return;
      }
      trapFocus(document.getElementById('drawer'), e);
      return;
    }

    if (e.key === 'Escape' && state.selectedIds.size > 0) {
      state.selectedIds.clear();
      renderLedger(getFilteredOperations());
      return;
    }

    const tag = document.activeElement ? document.activeElement.tagName : '';
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (inInput) return;

    if (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т') {
      e.preventDefault();
      focusOrOpenAddForm();
    } else if (e.key === '/') {
      e.preventDefault();
      const searchEl = document.getElementById('filter-search');
      if (searchEl) searchEl.focus();
      else window.location.href = 'transactions.html';
    }
  });

  // Scrollspy через IntersectionObserver (только на одностраничном варианте)
  if ('IntersectionObserver' in window && document.body.dataset.page === 'single') {
    const navLinks = document.querySelectorAll('.nav-link[data-nav]');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((l) => l.classList.toggle('is-active', l.dataset.nav === id));
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px' }
    );
    ['overview', 'operations', 'analytics'].forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) observer.observe(sec);
    });
  }
}

/* ==========================================================================
   16. Инициализация
   ========================================================================== */
async function init() {
  document.body.classList.add('is-auth-pending');

  const dateLabelEl = document.getElementById('current-date-label');
  if (dateLabelEl) {
    const dateLabel = new Intl.DateTimeFormat('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    dateLabelEl.textContent = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
  }

  // Быстро применяем кэшированную тему до ответа сервера, чтобы избежать мигания
  const cachedTheme = storage.getRaw(STORAGE_KEYS.themeCache);
  if (cachedTheme === 'dark' || cachedTheme === 'light') {
    document.documentElement.setAttribute('data-theme', cachedTheme);
  }

  // Применяем фильтр месяца из URL (при клике по столбцу в аналитике)
  try {
    const params = new URLSearchParams(window.location.search);
    const monthParam = params.get('month');
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      state.filters.month = monthParam;
      const clean = window.location.pathname.split('/').pop() || 'transactions.html';
      window.history.replaceState({}, '', clean);
    }
  } catch {}

  const loadRes = await loadInitialData();
  if (loadRes && loadRes.redirecting) return;

  document.body.classList.remove('is-auth-pending');
  setupEventListeners();
  renderAll();
}

document.addEventListener('DOMContentLoaded', init);
