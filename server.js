'use strict';

require('dotenv').config({ quiet: true });

const path = require('node:path');
const express = require('express');
const { createDatabase } = require('./backend/db');
const { createApiRouter } = require('./backend/routes');

function createApp(options = {}) {
  const repo = options.repo || createDatabase(options);
  const app = express();

  app.disable('x-powered-by');

  // Разрешаем локальные CORS-запросы (например, если HTML открыт через Live Server)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.use(express.json({ limit: '5mb' }));

  // REST API
  app.use('/api', createApiRouter(repo));

  // Безопасная раздача только публичных файлов фронтенда (без доступа к .env, data/*.db и серверному коду)
  const rootDir = __dirname;
  const publicFiles = new Map([
    ['/', path.join(rootDir, 'index.html')],
    ['/index.html', path.join(rootDir, 'index.html')],
    ['/transactions.html', path.join(rootDir, 'transactions.html')],
    ['/analytics.html', path.join(rootDir, 'analytics.html')],
    ['/auth.html', path.join(rootDir, 'auth.html')],
    ['/login', path.join(rootDir, 'auth.html')],
    ['/auth.js', path.join(rootDir, 'auth.js')],
    ['/style.css', path.join(rootDir, 'style.css')],
    ['/app.js', path.join(rootDir, 'app.js')],
  ]);

  app.get([...publicFiles.keys()], (req, res) => {
    const filePath = publicFiles.get(req.path);
    res.sendFile(filePath);
  });

  // 404 для неизвестных API-маршрутов
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API маршрут не найден' });
  });

  // Централизованный обработчик ошибок
  app.use((err, _req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
    }
    console.error('[Server Error]', err);
    return res.status(500).json({ error: 'Внутренняя ошибка сервера при обращении к БД' });
  });

  app.locals.repo = repo;
  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp();
  const repo = app.locals.repo;

  repo
    .init()
    .then(() => {
      app.listen(PORT, () => {
        const modeLabel =
          repo.engine === 'turso'
            ? 'Turso Cloud (libSQL)'
            : 'Локальная БД libSQL/SQLite (фолбэк, укажите TURSO_DATABASE_URL в .env для облака)';
        console.log(`Сервер запущен: http://localhost:${PORT}`);
        console.log(`Режим БД: ${modeLabel}`);
        console.log(`Источник данных: ${repo.dbTarget}`);
      });
    })
    .catch((err) => {
      console.error('Не удалось подключиться или инициализировать базу данных:', err.message || err);
      process.exit(1);
    });
}

module.exports = {
  createApp,
};
