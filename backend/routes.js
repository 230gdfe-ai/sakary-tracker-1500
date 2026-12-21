'use strict';

const express = require('express');
const {
  validateOperationInput,
  validateViewInput,
  validateSettingsInput,
  validateRegisterInput,
  validateLoginInput,
} = require('./validators');
const {
  SESSION_TTL_MS,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
  extractRequestToken,
  setSessionCookie,
  clearSessionCookie,
  createAuthMiddleware,
} = require('./auth');

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function getPrevMonthKey(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function todayYMD() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function createApiRouter(repo) {
  const router = express.Router();
  const requireAuth = createAuthMiddleware(repo);

  // =========================================================================
  // Публичные маршруты: Health & Аутентификация
  // =========================================================================
  router.get(
    '/health',
    asyncHandler(async (_req, res) => {
      await repo.init();
      res.json({
        ok: true,
        engine: repo.engine,
        remote: repo.isRemote,
        timestamp: Date.now(),
      });
    })
  );

  router.post(
    '/auth/register',
    asyncHandler(async (req, res) => {
      const check = validateRegisterInput(req.body);
      if (!check.ok) {
        return res.status(400).json({ error: check.error, errors: check.errors });
      }

      const passwordHash = await hashPassword(check.value.password);
      let user;
      try {
        user = await repo.createUser({
          name: check.value.name,
          email: check.value.email,
          passwordHash,
          seedDemo: check.value.seedDemo,
        });
      } catch (err) {
        if (err && err.code === 'DUPLICATE_EMAIL') {
          return res.status(409).json({
            error: 'Пользователь с таким email уже зарегистрирован',
            errors: { email: 'Пользователь с таким email уже зарегистрирован' },
          });
        }
        throw err;
      }

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      await repo.createSession(user.id, tokenHash, SESSION_TTL_MS);
      setSessionCookie(res, rawToken);

      return res.status(201).json({
        user: { id: user.id, name: user.name, email: user.email },
        token: rawToken,
      });
    })
  );

  router.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      const check = validateLoginInput(req.body);
      if (!check.ok) {
        return res.status(400).json({ error: check.error, errors: check.errors });
      }

      const record = await repo.getUserWithPasswordByEmail(check.value.email);
      if (!record) {
        return res.status(401).json({ error: 'Неверный email или пароль' });
      }

      const validPassword = await verifyPassword(check.value.password, record.passwordHash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Неверный email или пароль' });
      }

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      await repo.createSession(record.user.id, tokenHash, SESSION_TTL_MS);
      setSessionCookie(res, rawToken);

      return res.json({
        user: {
          id: record.user.id,
          name: record.user.name,
          email: record.user.email,
        },
        token: rawToken,
      });
    })
  );

  router.post(
    '/auth/logout',
    asyncHandler(async (req, res) => {
      const token = extractRequestToken(req);
      if (token) {
        const tokenHash = hashSessionToken(token);
        await repo.deleteSession(tokenHash);
      }
      clearSessionCookie(res);
      return res.json({ ok: true });
    })
  );

  router.get(
    '/auth/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      return res.json({
        user: {
          id: req.user.id,
          name: req.user.name,
          email: req.user.email,
        },
      });
    })
  );

  // =========================================================================
  // Все маршруты ниже требуют авторизации и работают только с данными req.user.id
  // =========================================================================
  router.use(requireAuth);

  // Единая загрузка всех данных авторизованного пользователя
  router.get(
    '/bootstrap',
    asyncHandler(async (req, res) => {
      const snapshot = await repo.getBootstrapData(req.user.id);
      res.json(snapshot);
    })
  );

  // Сводная аналитика авторизованного пользователя
  router.get(
    '/analytics/summary',
    asyncHandler(async (req, res) => {
      const allOps = await repo.listOperations(req.user.id);
      const filteredOps = await repo.listOperations(req.user.id, {
        type: req.query.type,
        category: req.query.category,
        month: req.query.month,
        query: req.query.query,
      });

      let allIncome = 0;
      let allExpense = 0;
      for (const op of allOps) {
        if (op.type === 'income') allIncome += op.amountMinor;
        else allExpense += op.amountMinor;
      }

      let periodIncome = 0;
      let periodExpense = 0;
      const byCategoryMap = new Map();
      for (const op of filteredOps) {
        if (op.type === 'income') {
          periodIncome += op.amountMinor;
        } else {
          periodExpense += op.amountMinor;
          byCategoryMap.set(op.category, (byCategoryMap.get(op.category) || 0) + op.amountMinor);
        }
      }

      const targetYm =
        req.query.month && req.query.month !== 'all'
          ? String(req.query.month)
          : todayYMD().slice(0, 7);
      const prevYm = getPrevMonthKey(targetYm);

      function calcDelta(opType) {
        let cur = 0;
        let prev = 0;
        for (const op of allOps) {
          if (op.type !== opType) continue;
          const ym = op.date.slice(0, 7);
          if (ym === targetYm) cur += op.amountMinor;
          else if (ym === prevYm) prev += op.amountMinor;
        }
        if (prev === 0) return null;
        return Math.round(((cur - prev) / prev) * 100);
      }

      const now = new Date();
      const monthlyHistory = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        monthlyHistory.push({ month: ym, incomeMinor: 0, expenseMinor: 0 });
      }
      const histMap = new Map(monthlyHistory.map((m) => [m.month, m]));
      for (const op of allOps) {
        const entry = histMap.get(op.date.slice(0, 7));
        if (entry) {
          if (op.type === 'income') entry.incomeMinor += op.amountMinor;
          else entry.expenseMinor += op.amountMinor;
        }
      }

      const expensesByCategory = [...byCategoryMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([category, amountMinor]) => ({
          category,
          amountMinor,
          sharePercent: periodExpense > 0 ? Math.round((amountMinor / periodExpense) * 100) : 0,
        }));

      res.json({
        balanceMinor: allIncome - allExpense,
        incomeMinor: periodIncome,
        expenseMinor: periodExpense,
        savingsRatePercent:
          periodIncome > 0
            ? Math.round(((periodIncome - periodExpense) / periodIncome) * 100)
            : null,
        incomeDeltaPercent: calcDelta('income'),
        expenseDeltaPercent: calcDelta('expense'),
        operationsCount: filteredOps.length,
        expensesByCategory,
        monthlyHistory,
      });
    })
  );

  // =========================================================================
  // Операции (Operations)
  // =========================================================================
  router.get(
    '/operations',
    asyncHandler(async (req, res) => {
      const ops = await repo.listOperations(req.user.id, {
        type: req.query.type,
        category: req.query.category,
        month: req.query.month,
        query: req.query.query,
        sortKey: req.query.sortKey,
        sortDir: req.query.sortDir,
      });
      res.json(ops);
    })
  );

  router.post(
    '/operations/bulk-delete',
    asyncHandler(async (req, res) => {
      const ids = req.body && Array.isArray(req.body.ids) ? req.body.ids : null;
      if (!ids || !ids.every((id) => typeof id === 'string' && id.length > 0)) {
        return res.status(400).json({ error: 'Ожидался массив идентификаторов ids' });
      }
      const deleted = await repo.bulkDeleteOperations(req.user.id, ids);
      return res.json({ ok: true, deleted });
    })
  );

  router.post(
    '/operations/restore',
    asyncHandler(async (req, res) => {
      const rawOps = req.body && Array.isArray(req.body.operations) ? req.body.operations : null;
      if (!rawOps || rawOps.length === 0) {
        return res.status(400).json({ error: 'Ожидался непустой массив operations' });
      }

      const validated = [];
      for (const item of rawOps) {
        const check = validateOperationInput(item, { partial: false, allowClientId: true });
        if (!check.ok) {
          return res.status(400).json({ error: check.error, errors: check.errors });
        }
        validated.push(check.value);
      }

      const restored = await repo.restoreOperations(req.user.id, validated);
      return res.status(201).json({ ok: true, operations: restored });
    })
  );

  router.post(
    '/operations/import',
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const mode = body.mode === 'replace' ? 'replace' : body.mode === 'merge' ? 'merge' : null;
      if (!mode) {
        return res.status(400).json({ error: 'Поле mode должно быть "merge" или "replace"' });
      }
      if (!Array.isArray(body.operations)) {
        return res
          .status(400)
          .json({ error: 'Не удалось прочитать данные: ожидался массив operations' });
      }

      const validatedOps = [];
      for (const item of body.operations) {
        const check = validateOperationInput(item, { partial: false, allowClientId: true });
        if (!check.ok || !check.value.id) {
          return res.status(400).json({ error: 'Некорректная схема операции при импорте' });
        }
        validatedOps.push(check.value);
      }

      let validatedViews = undefined;
      if (Array.isArray(body.views)) {
        validatedViews = [];
        for (const v of body.views) {
          const vCheck = validateViewInput(v);
          if (vCheck.ok) validatedViews.push(vCheck.value);
        }
      }

      let validatedSettings = undefined;
      if (body.settings && typeof body.settings === 'object') {
        const sCheck = validateSettingsInput(body.settings);
        if (sCheck.ok) validatedSettings = sCheck.value;
      }

      const result = await repo.importOperations(req.user.id, {
        mode,
        operations: validatedOps,
        views: validatedViews,
        settings: validatedSettings,
      });

      return res.json(result);
    })
  );

  router.get(
    '/operations/:id',
    asyncHandler(async (req, res) => {
      const op = await repo.getOperation(req.user.id, req.params.id);
      if (!op) {
        return res.status(404).json({ error: 'Операция не найдена' });
      }
      return res.json(op);
    })
  );

  router.post(
    '/operations',
    asyncHandler(async (req, res) => {
      const check = validateOperationInput(req.body, { partial: false, allowClientId: true });
      if (!check.ok) {
        return res.status(400).json({ error: check.error, errors: check.errors });
      }
      const created = await repo.createOperation(req.user.id, check.value);
      return res.status(201).json(created);
    })
  );

  router.put(
    '/operations/:id',
    asyncHandler(async (req, res) => {
      const check = validateOperationInput(req.body, { partial: false, allowClientId: false });
      if (!check.ok) {
        return res.status(400).json({ error: check.error, errors: check.errors });
      }
      const updated = await repo.updateOperation(req.user.id, req.params.id, check.value);
      if (!updated) {
        return res.status(404).json({ error: 'Операция не найдена' });
      }
      return res.json(updated);
    })
  );

  router.delete(
    '/operations/:id',
    asyncHandler(async (req, res) => {
      const ok = await repo.deleteOperation(req.user.id, req.params.id);
      if (!ok) {
        return res.status(404).json({ error: 'Операция не найдена' });
      }
      return res.json({ ok: true });
    })
  );

  // Сброс демо-данных для текущего пользователя
  router.post(
    '/demo/reset',
    asyncHandler(async (req, res) => {
      const operations = await repo.resetDemo(req.user.id);
      res.json({ ok: true, operations });
    })
  );

  // =========================================================================
  // Сохранённые представления (Saved Views)
  // =========================================================================
  router.get(
    '/views',
    asyncHandler(async (req, res) => {
      res.json(await repo.listViews(req.user.id));
    })
  );

  router.post(
    '/views',
    asyncHandler(async (req, res) => {
      const check = validateViewInput(req.body);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      try {
        const created = await repo.createView(req.user.id, check.value);
        return res.status(201).json(created);
      } catch (err) {
        if (err && err.code === 'DUPLICATE_VIEW_NAME') {
          return res.status(409).json({ error: 'Вид с таким названием уже есть' });
        }
        throw err;
      }
    })
  );

  router.put(
    '/views/reorder',
    asyncHandler(async (req, res) => {
      const orderedIds = req.body && Array.isArray(req.body.orderedIds) ? req.body.orderedIds : null;
      if (!orderedIds || !orderedIds.every((id) => typeof id === 'string' && id.length > 0)) {
        return res.status(400).json({ error: 'Ожидался массив идентификаторов orderedIds' });
      }
      const views = await repo.reorderViews(req.user.id, orderedIds);
      return res.json(views);
    })
  );

  router.delete(
    '/views/:id',
    asyncHandler(async (req, res) => {
      const ok = await repo.deleteView(req.user.id, req.params.id);
      if (!ok) {
        return res.status(404).json({ error: 'Представление не найдено' });
      }
      return res.json({ ok: true });
    })
  );

  // =========================================================================
  // Настройки (Settings)
  // =========================================================================
  router.get(
    '/settings',
    asyncHandler(async (req, res) => {
      res.json(await repo.getSettings(req.user.id));
    })
  );

  router.put(
    '/settings',
    asyncHandler(async (req, res) => {
      const check = validateSettingsInput(req.body);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      const updated = await repo.updateSettings(req.user.id, check.value);
      return res.json(updated);
    })
  );

  return router;
}

module.exports = {
  createApiRouter,
};
