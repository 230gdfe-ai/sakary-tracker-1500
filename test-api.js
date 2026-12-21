'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createClient } = require('@libsql/client');
const { createApp } = require('./server');
const { resolveConnectionConfig } = require('./backend/db');

async function runTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salary-tracker-auth-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  // Предварительно создаём старую однопользовательскую таблицу v1 (без user_id),
  // чтобы проверить автоматическую миграцию на мультипользовательскую схему v2
  const legacyClient = createClient({ url: 'file:' + dbPath.replace(/\\/g, '/') });
  await legacyClient.execute(
    'CREATE TABLE operations (id TEXT PRIMARY KEY, type TEXT, amount_minor INTEGER)'
  );
  legacyClient.close();

  const app = createApp({ dbPath });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(method, urlPath, body, token = null) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data: payload, headers: res.headers };
  }

  try {
    // 1. Конфиг Turso и публичные страницы / защита серверных файлов
    const tursoCfg = resolveConnectionConfig({
      url: 'libsql://salary-tracker-demo.turso.io',
      authToken: 'test-jwt-token',
    });
    assert.equal(tursoCfg.engine, 'turso');
    assert.equal(tursoCfg.isRemote, true);

    const health = await req('GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    const authPage = await req('GET', '/auth.html');
    assert.equal(authPage.status, 200);
    assert.ok(String(authPage.data).includes('Вход в аккаунт'));

    assert.equal((await req('GET', '/.env')).status, 404);
    assert.equal((await req('GET', '/server.js')).status, 404);
    assert.equal((await req('GET', '/data/finance.db')).status, 404);

    // 2. Защита данных без авторизации (401)
    assert.equal((await req('GET', '/api/bootstrap')).status, 401);
    assert.equal((await req('GET', '/api/operations')).status, 401);
    assert.equal((await req('GET', '/api/views')).status, 401);
    assert.equal((await req('GET', '/api/settings')).status, 401);
    assert.equal((await req('GET', '/api/auth/me')).status, 401);

    // 3. Регистрация: валидация, создание User A (с демо-данными) и User B (чистый аккаунт)
    const badReg = await req('POST', '/api/auth/register', {
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    assert.equal(badReg.status, 400);

    const regA = await req('POST', '/api/auth/register', {
      name: 'Алексей',
      email: 'Alex@Example.com',
      password: 'password123',
      seedDemo: true,
    });
    assert.equal(regA.status, 201);
    assert.equal(regA.data.user.email, 'alex@example.com');
    assert.ok(regA.data.token);
    assert.ok((regA.headers.get('set-cookie') || '').includes('finance_session='));
    const tokenA = regA.data.token;

    // Повторная регистрация на тот же email (в другом регистре) -> 409
    const dupReg = await req('POST', '/api/auth/register', {
      name: 'Алексей 2',
      email: 'alex@example.com',
      password: 'password123',
    });
    assert.equal(dupReg.status, 409);

    // Регистрация второго пользователя (Мария) без демо-данных
    const regB = await req('POST', '/api/auth/register', {
      name: 'Мария',
      email: 'maria@example.com',
      password: 'secretPassword!',
      seedDemo: false,
    });
    assert.equal(regB.status, 201);
    const tokenB = regB.data.token;

    // 4. Проверка стартовых данных и строгой изоляции между User A и User B
    const bootA = await req('GET', '/api/bootstrap', undefined, tokenA);
    assert.equal(bootA.status, 200);
    assert.equal(bootA.data.user.name, 'Алексей');
    assert.ok(bootA.data.operations.length > 20, 'У User A должны быть демо-операции');

    const bootB = await req('GET', '/api/bootstrap', undefined, tokenB);
    assert.equal(bootB.status, 200);
    assert.equal(bootB.data.user.name, 'Мария');
    assert.equal(bootB.data.operations.length, 0, 'У User B аккаунт должен быть чистым (0 операций)');

    // User A создаёт личную операцию, представление и меняет настройки
    const opA = await req(
      'POST',
      '/api/operations',
      {
        id: 'shared-id-1',
        type: 'income',
        amountMinor: 25000000,
        category: 'Зарплата',
        date: '2026-12-21',
        comment: 'Личная зарплата Алексея',
      },
      tokenA
    );
    assert.equal(opA.status, 201);

    const viewA = await req(
      'POST',
      '/api/views',
      {
        name: 'Мой бюджет',
        filters: { type: 'income', category: 'all', month: 'all', query: '' },
        sort: { key: 'date', dir: 'desc' },
      },
      tokenA
    );
    assert.equal(viewA.status, 201);

    await req('PUT', '/api/settings', { theme: 'dark', currency: 'KZT' }, tokenA);

    // User B не видит операцию, вид и настройки User A и не может их изменить или удалить!
    assert.equal((await req('GET', '/api/operations', undefined, tokenB)).data.length, 0);
    assert.equal((await req('GET', '/api/views', undefined, tokenB)).data.length, 0);
    assert.deepEqual((await req('GET', '/api/settings', undefined, tokenB)).data, {
      theme: 'light',
      currency: 'RUB',
    });
    assert.equal((await req('GET', '/api/operations/shared-id-1', undefined, tokenB)).status, 404);
    assert.equal((await req('DELETE', '/api/operations/shared-id-1', undefined, tokenB)).status, 404);

    // User B может создать свою операцию с тем же ID и вид с тем же названием без конфликта!
    const opB = await req(
      'POST',
      '/api/operations',
      {
        id: 'shared-id-1',
        type: 'expense',
        amountMinor: 450000,
        category: 'Продукты',
        date: '2026-12-21',
        comment: 'Покупки Марии',
      },
      tokenB
    );
    assert.equal(opB.status, 201);

    const viewB = await req(
      'POST',
      '/api/views',
      {
        name: 'Мой бюджет',
        filters: { type: 'expense', category: 'all', month: 'all', query: '' },
        sort: { key: 'amount', dir: 'desc' },
      },
      tokenB
    );
    assert.equal(viewB.status, 201);

    // Аналитика User B учитывает только операцию Марии (-4 500 ₽)
    const summaryB = await req('GET', '/api/analytics/summary', undefined, tokenB);
    assert.equal(summaryB.status, 200);
    assert.equal(summaryB.data.balanceMinor, -450000);
    assert.equal(summaryB.data.operationsCount, 1);

    // Операция Алексея осталась нетронутой (+250 000)
    const checkOpA = await req('GET', '/api/operations/shared-id-1', undefined, tokenA);
    assert.equal(checkOpA.status, 200);
    assert.equal(checkOpA.data.amountMinor, 25000000);

    // 5. Вход (Login), /auth/me и Выход (Logout)
    const badLogin = await req('POST', '/api/auth/login', {
      email: 'maria@example.com',
      password: 'wrong-password',
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await req('POST', '/api/auth/login', {
      email: 'MARIA@example.com',
      password: 'secretPassword!',
    });
    assert.equal(goodLogin.status, 200);
    const tokenB2 = goodLogin.data.token;

    const meRes = await req('GET', '/api/auth/me', undefined, tokenB2);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.email, 'maria@example.com');

    const logoutRes = await req('POST', '/api/auth/logout', undefined, tokenB2);
    assert.equal(logoutRes.status, 200);

    // После logout токен больше не действителен
    const meAfterLogout = await req('GET', '/api/auth/me', undefined, tokenB2);
    assert.equal(meAfterLogout.status, 401);

    console.log('Все тесты регистрации, авторизации и мультипользовательской изоляции пройдены!');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    app.locals.repo.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {}
  }
}

runTests().catch((err) => {
  console.error('Ошибка тестов:', err);
  process.exit(1);
});
