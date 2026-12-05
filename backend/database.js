const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DEFAULT_DB_PATH = path.join(__dirname, 'database', 'review_tracker.db');

function ensureWritableDir(targetPath) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Initializes and returns the SQLite database connection, creating the
 * `submissions` table and seeding sample records if the table is empty.
 * @param {string} [dbPath] - Optional custom database path (useful for tests).
 * @param {{ skipSeed?: boolean }} [options] - Initialization options.
 * @returns {import('better-sqlite3').Database}
 */
function initDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH, options = {}) {
  let resolvedPath = dbPath;
  try {
    ensureWritableDir(resolvedPath);
  } catch (err) {
    if (resolvedPath !== DEFAULT_DB_PATH && (err.code === 'EACCES' || err.code === 'EPERM' || err.code === 'EROFS')) {
      console.warn(
        `Warning: Cannot access "${resolvedPath}" (${err.code}). Falling back to default SQLite path "${DEFAULT_DB_PATH}".`
      );
      resolvedPath = DEFAULT_DB_PATH;
      ensureWritableDir(resolvedPath);
    } else {
      throw err;
    }
  }

  const db = new Database(resolvedPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_title TEXT NOT NULL,
      github_url TEXT NOT NULL,
      summary TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Changes Requested')),
      feedback TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  if (!options.skipSeed && process.env.SKIP_SEED !== 'true') {
    const row = db.prepare('SELECT COUNT(*) AS count FROM submissions').get();
    if (row.count === 0) {
      const seedStmt = db.prepare(`
        INSERT INTO submissions (project_title, github_url, summary, status, feedback)
        VALUES (@project_title, @github_url, @summary, @status, @feedback)
      `);

      const seedRecords = [
        {
          project_title: 'Portfolio Website',
          github_url: 'https://github.com/example/portfolio-website',
          summary: 'Responsive personal portfolio built with semantic HTML5, CSS Grid, and interactive vanilla JavaScript project filters.',
          status: 'Pending',
          feedback: null
        },
        {
          project_title: 'E-commerce Storefront',
          github_url: 'https://github.com/example/ecommerce-storefront',
          summary: 'Full-stack product catalog with shopping cart state persistence, checkout form validation, and REST API integration.',
          status: 'Approved',
          feedback: 'Clean architecture, responsive breakpoints work well, and all edge cases are handled.'
        },
        {
          project_title: 'Real-Time Chat App',
          github_url: 'https://github.com/example/realtime-chat-app',
          summary: 'Room-based messaging app featuring message history, typing indicators, and dark/light theme support.',
          status: 'Changes Requested',
          feedback: 'Please improve mobile navigation spacing and add server-side validation for empty messages.'
        }
      ];

      const insertMany = db.transaction((records) => {
        for (const record of records) {
          seedStmt.run(record);
        }
      });

      insertMany(seedRecords);
    }
  }

  return db;
}

module.exports = {
  initDatabase,
  DEFAULT_DB_PATH
};
