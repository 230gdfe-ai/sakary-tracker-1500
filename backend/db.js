'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const DEFAULT_LOCAL_DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), 'finance.db')
  : path.join(__dirname, '..', 'data', 'finance.db');
const SCHEMA_SQL_PATH = path.join(__dirname, 'schema.sql');

function createLibsqlClient(clientConfig, isRemote, hasSyncUrl) {
  // Для удалённого подключения к Turso (libsql:// или https://) без локальной реплики
  // используем чистый JS/HTTP клиент (@libsql/client/web), совместимый с Vercel Serverless
  if (isRemote && !hasSyncUrl) {
    const { createClient } = require('@libsql/client/web');
    return createClient(clientConfig);
  }
  const { createClient } = require('@libsql/client');
  return createClient(clientConfig);
}

function toLocalYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildSeedOperations(now = new Date()) {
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

function mapUserRow(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    theme: String(row.theme) === 'dark' ? 'dark' : 'light',
    currency: String(row.currency || 'RUB'),
    createdAt: Number(row.created_at),
  };
}

function mapOperationRow(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    type: String(row.type),
    amountMinor: Number(row.amount_minor),
    category: String(row.category),
    date: String(row.date),
    comment: row.comment ? String(row.comment) : '',
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function mapViewRow(row) {
  if (!row) return null;
  let filters = { type: 'all', category: 'all', month: 'all', query: '' };
  let sort = { key: 'date', dir: 'desc' };
  try {
    filters = JSON.parse(String(row.filters_json));
  } catch {}
  try {
    sort = JSON.parse(String(row.sort_json));
  } catch {}
  return {
    id: String(row.id),
    name: String(row.name),
    filters,
    sort,
    createdAt: Number(row.created_at),
  };
}

function toLibsqlFileUrl(filePath) {
  if (filePath === ':memory:') return ':memory:';
  if (/^(file:|libsql:|https?:|wss?:)/i.test(filePath)) return filePath;
  const abs = path.resolve(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  return 'file:' + abs.replace(/\\/g, '/');
}

function resolveConnectionConfig(options = {}) {
  if (options.url || options.dbPath) {
    const rawTarget = options.url || options.dbPath;
    const url = toLibsqlFileUrl(rawTarget);
    const isRemote = /^(libsql:|https?:|wss?:)/i.test(url);
    return {
      url,
      authToken: options.authToken || undefined,
      syncUrl: options.syncUrl || undefined,
      isRemote,
      engine: isRemote || options.syncUrl ? 'turso' : 'libsql-local',
      displayTarget: isRemote ? url.replace(/\/\/([^@/]+)@/, '//***@') : rawTarget,
    };
  }

  const envTursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const envAuthToken = (process.env.TURSO_AUTH_TOKEN || '').trim() || undefined;
  const envSyncUrl = (process.env.TURSO_SYNC_URL || '').trim() || undefined;

  if (envTursoUrl) {
    const url = toLibsqlFileUrl(envTursoUrl);
    const isRemote = /^(libsql:|https?:|wss?:)/i.test(url);
    if (isRemote && !envAuthToken) {
      console.warn(
        '[Turso] Внимание: задан удалённый TURSO_DATABASE_URL, но не указан TURSO_AUTH_TOKEN в .env'
      );
    }
    return {
      url,
      authToken: envAuthToken,
      syncUrl: envSyncUrl,
      isRemote,
      engine: isRemote || envSyncUrl ? 'turso' : 'libsql-local',
      displayTarget: url.replace(/\/\/([^@/]+)@/, '//***@'),
    };
  }

  const fallbackPath = process.env.DB_PATH || DEFAULT_LOCAL_DB_PATH;
  const url = toLibsqlFileUrl(fallbackPath);
  return {
    url,
    authToken: undefined,
    syncUrl: undefined,
    isRemote: false,
    engine: 'libsql-local',
    displayTarget: fallbackPath,
  };
}

const SQL = {
  insertOp: `
    INSERT INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  upsertOp: `
    INSERT INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      type = excluded.type,
      amount_minor = excluded.amount_minor,
      category = excluded.category,
      date = excluded.date,
      comment = excluded.comment,
      updated_at = excluded.updated_at
  `,
  insertIgnoreOp: `
    INSERT OR IGNORE INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  updateOp: `
    UPDATE operations
    SET type = ?, amount_minor = ?, category = ?, date = ?, comment = ?, updated_at = ?
    WHERE user_id = ? AND id = ?
  `,
  upsertView: `
    INSERT INTO views (id, user_id, name, filters_json, sort_json, position, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      name = excluded.name,
      filters_json = excluded.filters_json,
      sort_json = excluded.sort_json,
      position = excluded.position
  `,
};

function createDatabase(options = {}) {
  const normalizedOpts = typeof options === 'string' ? { dbPath: options } : options;
  const config = resolveConnectionConfig(normalizedOpts);

  const clientConfig = { url: config.url };
  if (config.authToken) clientConfig.authToken = config.authToken;
  if (config.syncUrl) {
    clientConfig.syncUrl = config.syncUrl;
    const syncInterval = Number(process.env.TURSO_SYNC_INTERVAL || 0);
    if (syncInterval > 0) clientConfig.syncInterval = syncInterval;
  }

  const client = createLibsqlClient(clientConfig, config.isRemote, Boolean(config.syncUrl));
  let initPromise = null;

  async function doInit() {
    if (!config.isRemote && config.url.startsWith('file:')) {
      await client.execute('PRAGMA journal_mode = WAL');
      await client.execute('PRAGMA foreign_keys = ON');
      await client.execute('PRAGMA busy_timeout = 5000');
    }

    // Автомиграция со старой однопользовательской схемы (v1 без колонки user_id)
    const opTableInfo = await client.execute('PRAGMA table_info(operations)');
    if (opTableInfo.rows.length > 0) {
      const hasUserId = opTableInfo.rows.some((col) => String(col.name) === 'user_id');
      if (!hasUserId) {
        await client.executeMultiple(`
          DROP TABLE IF EXISTS operations;
          DROP TABLE IF EXISTS views;
          DROP TABLE IF EXISTS settings;
        `);
      }
    }

    const schemaSql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
    await client.executeMultiple(schemaSql);
  }

  const repo = {
    client,
    config,
    engine: config.engine,
    isRemote: config.isRemote,
    dbTarget: config.displayTarget,

    init() {
      if (!initPromise) {
        initPromise = doInit().catch((err) => {
          initPromise = null;
          throw err;
        });
      }
      return initPromise;
    },

    // =========================================================================
    // Пользователи и сессии (Auth)
    // =========================================================================
    async createUser({ name, email, passwordHash, seedDemo = false }) {
      await this.init();
      const normalizedEmail = email.trim().toLowerCase();

      const existing = await client.execute({
        sql: 'SELECT id FROM users WHERE email = ?',
        args: [normalizedEmail],
      });
      if (existing.rows.length > 0) {
        const err = new Error('Пользователь с таким email уже зарегистрирован');
        err.code = 'DUPLICATE_EMAIL';
        throw err;
      }

      const id = crypto.randomUUID();
      const now = Date.now();
      const stmts = [
        {
          sql: `
            INSERT INTO users (id, email, name, password_hash, theme, currency, seeded, created_at)
            VALUES (?, ?, ?, ?, 'light', 'RUB', ?, ?)
          `,
          args: [id, normalizedEmail, name.trim(), passwordHash, seedDemo ? 1 : 0, now],
        },
      ];

      if (seedDemo) {
        const seedOps = buildSeedOperations();
        for (const op of seedOps) {
          stmts.push({
            sql: SQL.upsertOp,
            args: [
              op.id,
              id,
              op.type,
              op.amountMinor,
              op.category,
              op.date,
              op.comment,
              op.createdAt,
              op.updatedAt,
            ],
          });
        }
      }

      try {
        await client.batch(stmts, 'write');
      } catch (err) {
        if (err && /UNIQUE constraint failed: users\.email/i.test(String(err.message))) {
          const dupErr = new Error('Пользователь с таким email уже зарегистрирован');
          dupErr.code = 'DUPLICATE_EMAIL';
          throw dupErr;
        }
        throw err;
      }

      return this.getUserById(id);
    },

    async getUserById(userId) {
      await this.init();
      const res = await client.execute({
        sql: 'SELECT id, email, name, theme, currency, created_at FROM users WHERE id = ?',
        args: [userId],
      });
      return mapUserRow(res.rows[0]);
    },

    async getUserWithPasswordByEmail(email) {
      await this.init();
      const res = await client.execute({
        sql: 'SELECT id, email, name, password_hash, theme, currency, created_at FROM users WHERE email = ?',
        args: [email.trim().toLowerCase()],
      });
      const row = res.rows[0];
      if (!row) return null;
      return {
        user: mapUserRow(row),
        passwordHash: String(row.password_hash),
      };
    },

    async createSession(userId, tokenHash, ttlMs) {
      await this.init();
      const now = Date.now();
      const expiresAt = now + ttlMs;
      await client.batch(
        [
          { sql: 'DELETE FROM sessions WHERE expires_at <= ?', args: [now] },
          {
            sql: 'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
            args: [tokenHash, userId, now, expiresAt],
          },
        ],
        'write'
      );
      return { expiresAt };
    },

    async getUserBySessionHash(tokenHash) {
      await this.init();
      const now = Date.now();
      const res = await client.execute({
        sql: `
          SELECT u.id, u.email, u.name, u.theme, u.currency, u.created_at
          FROM sessions s
          JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ? AND s.expires_at > ?
        `,
        args: [tokenHash, now],
      });
      return mapUserRow(res.rows[0]);
    },

    async deleteSession(tokenHash) {
      await this.init();
      await client.execute({
        sql: 'DELETE FROM sessions WHERE token_hash = ?',
        args: [tokenHash],
      });
    },

    // =========================================================================
    // Настройки пользователя (Settings)
    // =========================================================================
    async getSettings(userId) {
      const user = await this.getUserById(userId);
      if (!user) return { theme: 'light', currency: 'RUB' };
      return {
        theme: user.theme,
        currency: user.currency,
      };
    },

    async updateSettings(userId, patch) {
      await this.init();
      const current = await this.getSettings(userId);
      const nextTheme = patch.theme !== undefined ? patch.theme : current.theme;
      const nextCurrency = patch.currency !== undefined ? patch.currency : current.currency;

      await client.execute({
        sql: 'UPDATE users SET theme = ?, currency = ? WHERE id = ?',
        args: [nextTheme, nextCurrency, userId],
      });

      return { theme: nextTheme, currency: nextCurrency };
    },

    // =========================================================================
    // Данные пользователя (Bootstrap, Operations, Views)
    // =========================================================================
    async getBootstrapData(userId) {
      await this.init();
      const [opsRes, viewsRes, userRes] = await client.batch(
        [
          {
            sql: 'SELECT * FROM operations WHERE user_id = ? ORDER BY date DESC, created_at DESC',
            args: [userId],
          },
          {
            sql: 'SELECT * FROM views WHERE user_id = ? ORDER BY position ASC, created_at ASC',
            args: [userId],
          },
          {
            sql: 'SELECT id, email, name, theme, currency, created_at FROM users WHERE id = ?',
            args: [userId],
          },
        ],
        'read'
      );

      const user = mapUserRow(userRes.rows[0]);

      return {
        engine: config.engine,
        user: user ? { id: user.id, name: user.name, email: user.email } : null,
        operations: opsRes.rows.map(mapOperationRow),
        views: viewsRes.rows.map(mapViewRow),
        settings: {
          theme: user ? user.theme : 'light',
          currency: user ? user.currency : 'RUB',
        },
      };
    },

    async listOperations(userId, filters = {}) {
      await this.init();
      const res = await client.execute({
        sql: 'SELECT * FROM operations WHERE user_id = ? ORDER BY date DESC, created_at DESC',
        args: [userId],
      });
      let ops = res.rows.map(mapOperationRow);

      if (filters.type && filters.type !== 'all') {
        ops = ops.filter((op) => op.type === filters.type);
      }
      if (filters.category && filters.category !== 'all') {
        ops = ops.filter((op) => op.category === filters.category);
      }
      if (filters.month && filters.month !== 'all') {
        ops = ops.filter((op) => op.date.slice(0, 7) === filters.month);
      }
      if (filters.query && typeof filters.query === 'string' && filters.query.trim()) {
        const q = filters.query.trim().toLowerCase();
        ops = ops.filter(
          (op) =>
            (op.comment || '').toLowerCase().includes(q) ||
            op.category.toLowerCase().includes(q)
        );
      }

      const sortKey = ['date', 'category', 'amount'].includes(filters.sortKey)
        ? filters.sortKey
        : 'date';
      const sortDir = filters.sortDir === 'asc' ? 'asc' : 'desc';
      const mult = sortDir === 'asc' ? 1 : -1;

      ops.sort((a, b) => {
        if (sortKey === 'date') {
          const cmp = a.date.localeCompare(b.date);
          if (cmp !== 0) return cmp * mult;
          return (a.createdAt - b.createdAt) * mult;
        }
        if (sortKey === 'category') {
          const cmp = a.category.localeCompare(b.category, 'ru');
          if (cmp !== 0) return cmp * mult;
          return b.date.localeCompare(a.date);
        }
        if (sortKey === 'amount') {
          const cmp = a.amountMinor - b.amountMinor;
          if (cmp !== 0) return cmp * mult;
          return b.date.localeCompare(a.date);
        }
        return 0;
      });

      return ops;
    },

    async getOperation(userId, id) {
      await this.init();
      const res = await client.execute({
        sql: 'SELECT * FROM operations WHERE user_id = ? AND id = ?',
        args: [userId, id],
      });
      return mapOperationRow(res.rows[0]);
    },

    async createOperation(userId, data) {
      await this.init();
      const now = Date.now();
      const id = data.id || crypto.randomUUID();
      const createdAt = data.createdAt || now;
      const updatedAt = data.updatedAt || createdAt;

      await client.execute({
        sql: SQL.upsertOp,
        args: [
          id,
          userId,
          data.type,
          data.amountMinor,
          data.category,
          data.date,
          data.comment || '',
          createdAt,
          updatedAt,
        ],
      });

      return this.getOperation(userId, id);
    },

    async updateOperation(userId, id, patch) {
      await this.init();
      const existing = await this.getOperation(userId, id);
      if (!existing) return null;

      const updated = {
        type: patch.type !== undefined ? patch.type : existing.type,
        amountMinor: patch.amountMinor !== undefined ? patch.amountMinor : existing.amountMinor,
        category: patch.category !== undefined ? patch.category : existing.category,
        date: patch.date !== undefined ? patch.date : existing.date,
        comment: patch.comment !== undefined ? patch.comment : existing.comment,
        updatedAt: patch.updatedAt || Date.now(),
      };

      await client.execute({
        sql: SQL.updateOp,
        args: [
          updated.type,
          updated.amountMinor,
          updated.category,
          updated.date,
          updated.comment,
          updated.updatedAt,
          userId,
          id,
        ],
      });

      return this.getOperation(userId, id);
    },

    async deleteOperation(userId, id) {
      await this.init();
      const res = await client.execute({
        sql: 'DELETE FROM operations WHERE user_id = ? AND id = ?',
        args: [userId, id],
      });
      return Number(res.rowsAffected || 0) > 0;
    },

    async bulkDeleteOperations(userId, ids) {
      await this.init();
      if (ids.length === 0) return 0;
      const stmts = ids.map((id) => ({
        sql: 'DELETE FROM operations WHERE user_id = ? AND id = ?',
        args: [userId, id],
      }));
      const results = await client.batch(stmts, 'write');
      return results.reduce((sum, r) => sum + Number(r.rowsAffected || 0), 0);
    },

    async restoreOperations(userId, operations) {
      await this.init();
      const now = Date.now();
      const ids = [];
      const stmts = operations.map((op) => {
        const id = op.id || crypto.randomUUID();
        const createdAt = op.createdAt || now;
        const updatedAt = op.updatedAt || createdAt;
        ids.push(id);
        return {
          sql: SQL.upsertOp,
          args: [
            id,
            userId,
            op.type,
            op.amountMinor,
            op.category,
            op.date,
            op.comment || '',
            createdAt,
            updatedAt,
          ],
        };
      });

      if (stmts.length > 0) {
        await client.batch(stmts, 'write');
      }

      const placeholders = ids.map(() => '?').join(', ');
      const res = await client.execute({
        sql: `SELECT * FROM operations WHERE user_id = ? AND id IN (${placeholders})`,
        args: [userId, ...ids],
      });
      return res.rows.map(mapOperationRow);
    },

    async importOperations(userId, { mode, operations, views, settings }) {
      await this.init();
      const now = Date.now();
      let added = 0;

      if (mode === 'replace') {
        const stmts = [{ sql: 'DELETE FROM operations WHERE user_id = ?', args: [userId] }];
        for (const op of operations) {
          stmts.push({
            sql: SQL.upsertOp,
            args: [
              op.id,
              userId,
              op.type,
              op.amountMinor,
              op.category,
              op.date,
              op.comment || '',
              op.createdAt || now,
              op.updatedAt || op.createdAt || now,
            ],
          });
          added++;
        }

        if (Array.isArray(views)) {
          stmts.push({ sql: 'DELETE FROM views WHERE user_id = ?', args: [userId] });
          views.forEach((v, idx) => {
            stmts.push({
              sql: SQL.upsertView,
              args: [
                v.id || crypto.randomUUID(),
                userId,
                v.name,
                JSON.stringify(v.filters),
                JSON.stringify(v.sort),
                idx,
                v.createdAt || now,
              ],
            });
          });
        }

        if (settings && typeof settings === 'object') {
          if (settings.theme) {
            stmts.push({
              sql: 'UPDATE users SET theme = ? WHERE id = ?',
              args: [settings.theme, userId],
            });
          }
          if (settings.currency) {
            stmts.push({
              sql: 'UPDATE users SET currency = ? WHERE id = ?',
              args: [settings.currency, userId],
            });
          }
        }

        await client.batch(stmts, 'write');
      } else {
        const stmts = operations.map((op) => ({
          sql: SQL.insertIgnoreOp,
          args: [
            op.id,
            userId,
            op.type,
            op.amountMinor,
            op.category,
            op.date,
            op.comment || '',
            op.createdAt || now,
            op.updatedAt || op.createdAt || now,
          ],
        }));
        if (stmts.length > 0) {
          const results = await client.batch(stmts, 'write');
          for (let i = 0; i < operations.length; i++) {
            added += Number(results[i].rowsAffected || 0);
          }
        }
      }

      const snapshot = await this.getBootstrapData(userId);
      return {
        added,
        operations: snapshot.operations,
        views: snapshot.views,
        settings: snapshot.settings,
      };
    },

    async resetDemo(userId) {
      await this.init();
      const seedOps = buildSeedOperations();
      const stmts = [{ sql: 'DELETE FROM operations WHERE user_id = ?', args: [userId] }];
      for (const op of seedOps) {
        stmts.push({
          sql: SQL.insertOp,
          args: [
            op.id,
            userId,
            op.type,
            op.amountMinor,
            op.category,
            op.date,
            op.comment,
            op.createdAt,
            op.updatedAt,
          ],
        });
      }
      stmts.push({
        sql: 'UPDATE users SET seeded = 1 WHERE id = ?',
        args: [userId],
      });
      await client.batch(stmts, 'write');
      return this.listOperations(userId);
    },

    async listViews(userId) {
      await this.init();
      const res = await client.execute({
        sql: 'SELECT * FROM views WHERE user_id = ? ORDER BY position ASC, created_at ASC',
        args: [userId],
      });
      return res.rows.map(mapViewRow);
    },

    async createView(userId, data) {
      await this.init();
      const tx = await client.transaction('write');
      try {
        const allRes = await tx.execute({
          sql: 'SELECT * FROM views WHERE user_id = ? ORDER BY position ASC, created_at ASC',
          args: [userId],
        });
        const lowerName = data.name.toLowerCase();
        const existingByName = allRes.rows.find(
          (r) => String(r.name).toLowerCase() === lowerName
        );
        if (existingByName && String(existingByName.id) !== data.id) {
          const err = new Error('Вид с таким названием уже есть');
          err.code = 'DUPLICATE_VIEW_NAME';
          throw err;
        }

        const id = data.id || crypto.randomUUID();
        const createdAt = data.createdAt || Date.now();
        const maxPos =
          allRes.rows.length > 0
            ? Math.max(...allRes.rows.map((r) => Number(r.position)))
            : -1;
        const pos = data.position !== undefined ? data.position : maxPos + 1;

        if (data.position !== undefined) {
          for (let idx = 0; idx < allRes.rows.length; idx++) {
            const row = allRes.rows[idx];
            if (idx >= data.position && String(row.id) !== id) {
              await tx.execute({
                sql: 'UPDATE views SET position = ? WHERE user_id = ? AND id = ?',
                args: [idx + 1, userId, String(row.id)],
              });
            }
          }
        }

        await tx.execute({
          sql: SQL.upsertView,
          args: [
            id,
            userId,
            data.name,
            JSON.stringify(data.filters),
            JSON.stringify(data.sort),
            pos,
            createdAt,
          ],
        });

        const insertedRes = await tx.execute({
          sql: 'SELECT * FROM views WHERE user_id = ? AND id = ?',
          args: [userId, id],
        });
        await tx.commit();
        return mapViewRow(insertedRes.rows[0]);
      } catch (err) {
        try {
          await tx.rollback();
        } catch {}
        throw err;
      } finally {
        tx.close();
      }
    },

    async reorderViews(userId, orderedIds) {
      await this.init();
      if (orderedIds.length > 0) {
        const stmts = orderedIds.map((id, index) => ({
          sql: 'UPDATE views SET position = ? WHERE user_id = ? AND id = ?',
          args: [index, userId, id],
        }));
        await client.batch(stmts, 'write');
      }
      return this.listViews(userId);
    },

    async deleteView(userId, id) {
      await this.init();
      const res = await client.execute({
        sql: 'DELETE FROM views WHERE user_id = ? AND id = ?',
        args: [userId, id],
      });
      return Number(res.rowsAffected || 0) > 0;
    },

    close() {
      client.close();
    },
  };

  return repo;
}

module.exports = {
  createDatabase,
  buildSeedOperations,
  resolveConnectionConfig,
};
