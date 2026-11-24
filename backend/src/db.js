// SQLite setup using Node's built-in node:sqlite (no native addons, zero setup).
// The database file lives in backend/data/ and is git-ignored; tests use :memory:.
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const DB_PATH =
  process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'leads.db');

function openDb(dbPath = DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS leads (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      email      TEXT NOT NULL,
      phone      TEXT NOT NULL DEFAULT '',
      company    TEXT NOT NULL DEFAULT '',
      source     TEXT NOT NULL DEFAULT 'Website',
      status     TEXT NOT NULL DEFAULT 'New'
                 CHECK (status IN ('New', 'Contacted', 'Qualified', 'Lost')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // Indexes: status is the main filter, name is the main search field.
  db.exec('CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_leads_name ON leads(name);');
  return db;
}

module.exports = { openDb, DB_PATH };
