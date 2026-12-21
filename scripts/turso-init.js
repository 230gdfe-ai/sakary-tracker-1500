'use strict';

require('dotenv').config({ quiet: true });

const { createDatabase } = require('../backend/db');

async function main() {
  const allowLocal = process.argv.includes('--local');
  const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

  if (!tursoUrl && !allowLocal) {
    console.error('Ошибка: переменная TURSO_DATABASE_URL не задана в файле .env.');
    console.error('Добавьте TURSO_DATABASE_URL и TURSO_AUTH_TOKEN в .env (см. .env.example)');
    console.error('или запустите с флагом --local для локальной БД.');
    process.exit(1);
  }

  if (/^(libsql:|https?:|wss?:)/i.test(tursoUrl) && !tursoToken) {
    console.error('Ошибка: для облачной БД Turso необходимо указать TURSO_AUTH_TOKEN в .env.');
    process.exit(1);
  }

  const repo = createDatabase();
  try {
    console.log(`Подключение к БД (${repo.engine}): ${repo.dbTarget} ...`);
    await repo.init();
    const [usersCnt, opsCnt] = await repo.client.batch(
      [
        'SELECT COUNT(*) AS cnt FROM users',
        'SELECT COUNT(*) AS cnt FROM operations',
      ],
      'read'
    );
    console.log('Мультипользовательская схема успешно проверена и инициализирована!');
    console.log(`- Пользователей: ${Number(usersCnt.rows[0].cnt)}`);
    console.log(`- Всего операций: ${Number(opsCnt.rows[0].cnt)}`);
  } finally {
    repo.close();
  }
}

main().catch((err) => {
  console.error('Ошибка инициализации БД Turso:', err.message || err);
  process.exit(1);
});
