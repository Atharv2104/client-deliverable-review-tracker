const path = require('path');
const express = require('express');
const cors = require('cors');
const { initDatabase } = require('./database');
const { createSubmissionsRouter } = require('./routes/submissions');

/**
 * Builds and configures the Express application with SQLite persistence.
 * @param {{ dbPath?: string, skipSeed?: boolean }} [options]
 * @returns {{ app: import('express').Express, db: import('better-sqlite3').Database }}
 */
function createApp(options = {}) {
  const app = express();
  const db = initDatabase(options.dbPath, { skipSeed: options.skipSeed });

  app.use(cors());
  app.use(express.json());

  // Serve static frontend assets
  const frontendDir = path.join(__dirname, '..', 'frontend');
  app.use(express.static(frontendDir));

  // REST API routes
  app.use('/api/submissions', createSubmissionsRouter(db));

  // API 404 handler
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      message: `API route not found: ${req.method} ${req.originalUrl}`
    });
  });

  // Global error handler (including malformed JSON payloads)
  app.use((err, req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({
        success: false,
        message: 'Invalid JSON payload.'
      });
    }

    console.error('Server error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.'
    });
  });

  return { app, db };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const { app, db } = createApp();

  const server = app.listen(PORT, () => {
    console.log(`ReviewFlow server running at http://localhost:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = {
  createApp
};
