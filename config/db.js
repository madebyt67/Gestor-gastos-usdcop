const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');
const { getEnv } = require('./env');

let dbInstance = null;

function openDatabase(dbPath) {
  return new Promise((resolve, reject) => {
    if (dbPath !== ':memory:') {
      const resolvedPath = path.resolve(dbPath);
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(db);
    });
  });
}

function getDb() {
  if (!dbInstance) {
    throw new Error('La base de datos no ha sido inicializada. Llama a initDb() primero.');
  }
  return dbInstance;
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows);
    });
  });
}

const SCHEMA_STATEMENTS = [
  'PRAGMA foreign_keys = ON;',
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    monthly_budget_cop REAL NOT NULL DEFAULT 0 CHECK (monthly_budget_cop >= 0),
    preferred_currency TEXT NOT NULL DEFAULT 'COP' CHECK (preferred_currency IN ('COP', 'USD')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`,
  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    color TEXT NOT NULL DEFAULT '#0d6efd',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (user_id, name, type)
  );`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    description TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'COP' CHECK (currency IN ('COP', 'USD')),
    exchange_rate REAL NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
    amount_cop REAL NOT NULL CHECK (amount_cop > 0),
    transaction_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
  );`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON transactions (user_id, transaction_date);`,
];

/**
 * Abre la conexión SQLite, activa llaves foráneas y asegura tablas e índices.
 */
async function initDb(customPath) {
  if (dbInstance) {
    await closeDb();
  }

  const targetPath = customPath || getEnv().dbPath;
  dbInstance = await openDatabase(targetPath);

  for (const statement of SCHEMA_STATEMENTS) {
    await run(statement);
  }

  return dbInstance;
}

function closeDb() {
  return new Promise((resolve, reject) => {
    if (!dbInstance) {
      resolve();
      return;
    }

    const dbToClose = dbInstance;
    dbInstance = null;
    dbToClose.close((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

module.exports = {
  initDb,
  closeDb,
  getDb,
  run,
  get,
  all,
};
