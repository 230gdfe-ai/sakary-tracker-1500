# Подключение облачной базы данных Turso

Приложение полностью подготовлено к работе с облачной базой данных **Turso (libSQL)** через официальный драйвер `@libsql/client`.

## 1. Создание базы в Turso

### Вариант А — через веб-панель (без установки CLI)
1. Зайдите на https://app.turso.tech и войдите в аккаунт (например, через GitHub).
2. Нажмите **Create Database**, задайте имя (например, `salary-tracker`) и выберите ближайший регион.
3. Откройте созданную базу и скопируйте:
   - **Database URL** (вида `libsql://salary-tracker-<ваш-логин>.turso.io`)
   - Нажмите **Create Token** (Read & Write) и скопируйте **Auth Token**.

### Вариант Б — через Turso CLI
```bash
turso auth login
turso db create salary-tracker
turso db show salary-tracker --url
turso db tokens create salary-tracker
```

---

## 2. Настройка `.env`

Откройте файл `.env` в корне проекта (или скопируйте `.env.example` в `.env`) и раскомментируйте две строки, вставив ваши данные:

```env
PORT=3000
TURSO_DATABASE_URL=libsql://salary-tracker-yourname.turso.io
TURSO_AUTH_TOKEN=eyJhbGciOiJFZERTQSI...
```

> Если `TURSO_DATABASE_URL` не задан, сервер автоматически использует локальный файл `data/finance.db` для офлайн-разработки.

---

## 3. Инициализация таблиц и миграция данных

- **Проверить подключение к Turso, создать таблицы и заполнить демо-данными (если база пустая):**
  ```bash
  npm run db:init
  ```
- **Перенести уже существующие локальные операции из `data/finance.db` в облако Turso:**
  ```bash
  # Добавить локальные записи к облачным без дублей:
  npm run db:push-local

  # Или полностью заменить содержимое базы Turso локальными данными:
  npm run db:push-local -- --replace
  ```
- При необходимости SQL-схему можно применить и напрямую: она находится в `backend/schema.sql`.

---

## 4. Запуск проекта

```bash
npm start
```

В консоли появится подтверждение подключения к облаку:
```text
Сервер запущен: http://localhost:3000
Режим БД: Turso Cloud (libSQL)
Источник данных: libsql://salary-tracker-yourname.turso.io
```

При деплое бэкенда на хостинг (Render, Railway, Fly.io и т.п.) достаточно добавить переменные окружения `TURSO_DATABASE_URL` и `TURSO_AUTH_TOKEN` в настройках сервиса.
