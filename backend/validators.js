'use strict';

const CURRENCIES = ['RUB', 'USD', 'EUR', 'KZT'];
const THEMES = ['light', 'dark'];

const CATEGORIES = {
  expense: [
    'Аренда',
    'Коммуналка',
    'Продукты',
    'Подписки',
    'Транспорт',
    'Связь',
    'Здоровье',
    'Развлечения',
    'Одежда',
    'Образование',
    'Кафе и рестораны',
    'Прочие расходы',
  ],
  income: [
    'Зарплата',
    'Подработка',
    'Премия',
    'Фриланс',
    'Подарок',
    'Возврат долга',
    'Инвестиции',
    'Прочие доходы',
  ],
};

const MAX_AMOUNT_MINOR = 999999999 * 100; // 999 999 999.00 в копейках

function isValidYMD(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function validateOperationInput(body, { partial = false, allowClientId = true } = {}) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const errors = {};
  const cleaned = {};

  if (allowClientId && body.id !== undefined) {
    if (typeof body.id !== 'string' || body.id.trim().length === 0 || body.id.length > 128) {
      errors.id = 'Некорректный идентификатор операции';
    } else {
      cleaned.id = body.id.trim();
    }
  }

  if (!partial || body.type !== undefined) {
    if (body.type !== 'income' && body.type !== 'expense') {
      errors.type = 'Тип операции должен быть "income" или "expense"';
    } else {
      cleaned.type = body.type;
    }
  }

  if (!partial || body.amountMinor !== undefined) {
    const amt = body.amountMinor;
    if (amt === undefined || amt === null || amt === '') {
      errors.amountMinor = 'Введите сумму';
    } else if (!Number.isInteger(amt) || amt <= 0) {
      errors.amountMinor = 'Сумма должна быть больше нуля';
    } else if (amt > MAX_AMOUNT_MINOR) {
      errors.amountMinor = 'Слишком большая сумма';
    } else {
      cleaned.amountMinor = amt;
    }
  }

  if (!partial || body.category !== undefined) {
    if (typeof body.category !== 'string' || !body.category.trim()) {
      errors.category = 'Выберите категорию';
    } else {
      cleaned.category = body.category.trim();
    }
  }

  if (!partial || body.date !== undefined) {
    if (!isValidYMD(body.date)) {
      errors.date = 'Укажите дату операции';
    } else {
      cleaned.date = body.date;
    }
  }

  if (body.comment !== undefined) {
    if (typeof body.comment !== 'string') {
      errors.comment = 'Комментарий должен быть строкой';
    } else {
      cleaned.comment = body.comment.trim().slice(0, 200);
    }
  } else if (!partial) {
    cleaned.comment = '';
  }

  if (body.createdAt !== undefined && Number.isInteger(body.createdAt) && body.createdAt > 0) {
    cleaned.createdAt = body.createdAt;
  }
  if (body.updatedAt !== undefined && Number.isInteger(body.updatedAt) && body.updatedAt > 0) {
    cleaned.updatedAt = body.updatedAt;
  }

  if (Object.keys(errors).length > 0) {
    const firstMsg = Object.values(errors)[0];
    return { ok: false, error: firstMsg, errors };
  }

  return { ok: true, value: cleaned };
}

function validateViewInput(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return { ok: false, error: 'Введите название' };
  }
  if (name.length > 30) {
    return { ok: false, error: 'Название вида не должно превышать 30 символов' };
  }

  const rawFilters = body.filters && typeof body.filters === 'object' ? body.filters : {};
  const filters = {
    type: ['all', 'income', 'expense'].includes(rawFilters.type) ? rawFilters.type : 'all',
    category: typeof rawFilters.category === 'string' && rawFilters.category ? rawFilters.category : 'all',
    month:
      rawFilters.month === 'all' || (typeof rawFilters.month === 'string' && /^\d{4}-\d{2}$/.test(rawFilters.month))
        ? rawFilters.month
        : 'all',
    query: typeof rawFilters.query === 'string' ? rawFilters.query.slice(0, 200) : '',
  };

  const rawSort = body.sort && typeof body.sort === 'object' ? body.sort : {};
  const sort = {
    key: ['date', 'category', 'amount'].includes(rawSort.key) ? rawSort.key : 'date',
    dir: ['asc', 'desc'].includes(rawSort.dir) ? rawSort.dir : 'desc',
  };

  const cleaned = {
    name,
    filters,
    sort,
  };

  if (typeof body.id === 'string' && body.id.trim().length > 0 && body.id.length <= 128) {
    cleaned.id = body.id.trim();
  }
  if (Number.isInteger(body.createdAt) && body.createdAt > 0) {
    cleaned.createdAt = body.createdAt;
  }
  if (Number.isInteger(body.position) && body.position >= 0) {
    cleaned.position = body.position;
  }

  return { ok: true, value: cleaned };
}

function validateSettingsInput(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const cleaned = {};
  if (body.theme !== undefined) {
    if (!THEMES.includes(body.theme)) {
      return { ok: false, error: 'Тема должна быть "light" или "dark"' };
    }
    cleaned.theme = body.theme;
  }
  if (body.currency !== undefined) {
    if (!CURRENCIES.includes(body.currency)) {
      return { ok: false, error: 'Неподдерживаемая валюта' };
    }
    cleaned.currency = body.currency;
  }

  if (Object.keys(cleaned).length === 0) {
    return { ok: false, error: 'Не переданы настройки для обновления' };
  }

  return { ok: true, value: cleaned };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateRegisterInput(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const errors = {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const seedDemo = Boolean(body.seedDemo);

  if (!name) {
    errors.name = 'Введите ваше имя';
  } else if (name.length < 2) {
    errors.name = 'Имя должно содержать минимум 2 символа';
  } else if (name.length > 60) {
    errors.name = 'Имя не должно превышать 60 символов';
  }

  if (!email) {
    errors.email = 'Введите email';
  } else if (email.length > 120 || !EMAIL_RE.test(email)) {
    errors.email = 'Введите корректный email';
  }

  if (!password) {
    errors.password = 'Введите пароль';
  } else if (password.length < 6) {
    errors.password = 'Пароль должен содержать не менее 6 символов';
  } else if (password.length > 128) {
    errors.password = 'Слишком длинный пароль';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, error: Object.values(errors)[0], errors };
  }

  return {
    ok: true,
    value: { name, email, password, seedDemo },
  };
}

function validateLoginInput(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !EMAIL_RE.test(email)) {
    errors.email = 'Введите корректный email';
  }
  if (!password) {
    errors.password = 'Введите пароль';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, error: Object.values(errors)[0], errors };
  }

  return {
    ok: true,
    value: { email, password },
  };
}

module.exports = {
  CURRENCIES,
  THEMES,
  CATEGORIES,
  MAX_AMOUNT_MINOR,
  isValidYMD,
  validateOperationInput,
  validateViewInput,
  validateSettingsInput,
  validateRegisterInput,
  validateLoginInput,
};
