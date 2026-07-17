// SQLite connection + schema. No migration framework - schema is small enough
// that CREATE TABLE IF NOT EXISTS on boot is the honest amount of tooling.
//
// Uses Node's built-in node:sqlite (stable since Node 22.5+) instead of the
// better-sqlite3 package: same prepare().run()/.get()/.all() API, zero
// native-compile step. Requires Node >= 22.5 - see package.json engines.
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'loopcv.db'));
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id),
    name TEXT DEFAULT '',
    location TEXT DEFAULT '',
    skills TEXT DEFAULT '[]',
    experience_years INTEGER DEFAULT 0,
    cv_filename TEXT,
    cv_text TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS loops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    keywords TEXT DEFAULT '[]',
    locations TEXT DEFAULT '[]',
    remote_ok INTEGER DEFAULT 1,
    active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    source_job_id TEXT NOT NULL,
    title TEXT NOT NULL,
    company TEXT DEFAULT '',
    location TEXT DEFAULT '',
    description TEXT DEFAULT '',
    remote INTEGER DEFAULT 0,
    apply_url TEXT NOT NULL,
    greenhouse_board TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(source, source_job_id)
  );

  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loop_id INTEGER NOT NULL REFERENCES loops(id),
    job_id INTEGER NOT NULL REFERENCES jobs(id),
    score INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(loop_id, job_id)
  );

  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL REFERENCES matches(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL,
    method TEXT NOT NULL,
    note TEXT DEFAULT '',
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

module.exports = db;
