'use strict';

require('dotenv').config({ quiet: true });

const fs = require('node:fs');
const path = require('node:path');
const { createDatabase } = require('../backend/db');

async function main() {
  const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  const localDbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'finance.db');

  if (!tursoUrl || !/^(libsql:|https?:|wss?:)/i.test(tursoUrl)) {
    console.error(
      'Ошибка: укажите удалённый адрес облачной БД в TURSO_DATABASE_URL (libsql://...) в файле .env.'
    );
    process.exit(1);
  }
  if (!tursoToken) {
    console.error('Ошибка: укажите TURSO_AUTH_TOKEN в файле .env.');
    process.exit(1);
  }
  if (!fs.existsSync(localDbPath)) {
    console.error(`Локальный файл БД не найден: ${localDbPath}`);
    process.exit(1);
  }

  const localRepo = createDatabase({ dbPath: localDbPath });
  const remoteRepo = createDatabase({
    url: tursoUrl,
    authToken: tursoToken,
  });

  try {
    await localRepo.init();
    await remoteRepo.init();

    const usersRes = await localRepo.client.execute('SELECT * FROM users');
    const opsRes = await localRepo.client.execute('SELECT * FROM operations');
    const viewsRes = await localRepo.client.execute('SELECT * FROM views');

    const stmts = [];
    for (const u of usersRes.rows) {
      stmts.push({
        sql: `
          INSERT OR IGNORE INTO users (id, email, name, password_hash, theme, currency, seeded, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          u.id,
          u.email,
          u.name,
          u.password_hash,
          u.theme,
          u.currency,
          u.seeded,
          u.created_at,
        ],
      });
    }
    for (const op of opsRes.rows) {
      stmts.push({
        sql: `
          INSERT OR IGNORE INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          op.id,
          op.user_id,
          op.type,
          op.amount_minor,
          op.category,
          op.date,
          op.comment,
          op.created_at,
          op.updated_at,
        ],
      });
    }
    for (const v of viewsRes.rows) {
      stmts.push({
        sql: `
          INSERT OR IGNORE INTO views (id, user_id, name, filters_json, sort_json, position, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          v.id,
          v.user_id,
          v.name,
          v.filters_json,
          v.sort_json,
          v.position,
          v.created_at,
        ],
      });
    }

    if (stmts.length > 0) {
      await remoteRepo.client.batch(stmts, 'write');
    }

    console.log(
      `Миграция завершена: обработано пользователей: ${usersRes.rows.length}, операций: ${opsRes.rows.length}, представлений: ${viewsRes.rows.length}.`
    );
  } finally {
    localRepo.close();
    remoteRepo.close();
  }
}

main().catch((err) => {
  console.error('Ошибка переноса данных в Turso:', err.message || err);
  process.exit(1);
});
