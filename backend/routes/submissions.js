const express = require('express');

const VALID_REVIEW_STATUSES = new Set(['Approved', 'Changes Requested']);

/**
 * Validates that a string is a properly formed GitHub repository URL.
 * Requires http/https protocol, github.com host, and an owner/repo path.
 * @param {unknown} rawUrl
 * @returns {{ valid: boolean, normalizedUrl?: string, error?: string }}
 */
function validateGitHubUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'GitHub repository URL is required.' };
  }

  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please provide a valid URL (e.g., https://github.com/owner/repo).' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'GitHub URL must start with https:// or http://.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== 'github.com' && hostname !== 'www.github.com') {
    return { valid: false, error: 'URL must belong to github.com (e.g., https://github.com/owner/repo).' };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    return { valid: false, error: 'GitHub URL must point to a repository (https://github.com/owner/repository).' };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

/**
 * Creates the Express router for `/api/submissions`.
 * @param {import('better-sqlite3').Database} db
 * @returns {import('express').Router}
 */
function createSubmissionsRouter(db) {
  const router = express.Router();

  // POST /api/submissions - Create a new project submission (forced Pending status)
  router.post('/', (req, res, next) => {
    try {
      const { project_title, github_url, summary } = req.body || {};

      const title = typeof project_title === 'string' ? project_title.trim() : '';
      if (!title) {
        return res.status(400).json({
          success: false,
          message: 'Project title is required.'
        });
      }

      if (title.length > 150) {
        return res.status(400).json({
          success: false,
          message: 'Project title must be 150 characters or fewer.'
        });
      }

      const urlCheck = validateGitHubUrl(github_url);
      if (!urlCheck.valid) {
        return res.status(400).json({
          success: false,
          message: urlCheck.error
        });
      }

      const cleanSummary = typeof summary === 'string' ? summary.trim() : '';
      if (!cleanSummary) {
        return res.status(400).json({
          success: false,
          message: 'Project summary is required.'
        });
      }

      if (cleanSummary.length > 2000) {
        return res.status(400).json({
          success: false,
          message: 'Project summary must be 2000 characters or fewer.'
        });
      }

      const insertStmt = db.prepare(`
        INSERT INTO submissions (project_title, github_url, summary, status)
        VALUES (?, ?, ?, 'Pending')
      `);

      const result = insertStmt.run(title, urlCheck.normalizedUrl, cleanSummary);
      const created = db
        .prepare('SELECT * FROM submissions WHERE id = ?')
        .get(result.lastInsertRowid);

      return res.status(201).json({
        success: true,
        message: 'Submission created successfully',
        status: created.status,
        data: created
      });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/submissions - Fetch all submissions (supports optional status & search filters)
  router.get('/', (req, res, next) => {
    try {
      const { status, search } = req.query;
      const conditions = [];
      const params = [];

      if (typeof status === 'string' && status.trim() && status !== 'All') {
        conditions.push('status = ?');
        params.push(status.trim());
      }

      if (typeof search === 'string' && search.trim()) {
        conditions.push('LOWER(project_title) LIKE ?');
        params.push(`%${search.trim().toLowerCase()}%`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const query = `
        SELECT * FROM submissions
        ${whereClause}
        ORDER BY datetime(created_at) DESC, id DESC
      `;

      const submissions = db.prepare(query).all(...params);

      return res.status(200).json({
        success: true,
        data: submissions
      });
    } catch (err) {
      return next(err);
    }
  });

  // PATCH /api/submissions/:id/review - Approve or request changes with mandatory feedback
  router.patch('/:id/review', (req, res, next) => {
    try {
      const submissionId = Number(req.params.id);
      if (!Number.isInteger(submissionId) || submissionId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid submission ID.'
        });
      }

      const existing = db
        .prepare('SELECT * FROM submissions WHERE id = ?')
        .get(submissionId);

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Submission not found.'
        });
      }

      const { status, feedback } = req.body || {};
      const nextStatus = typeof status === 'string' ? status.trim() : '';

      if (!VALID_REVIEW_STATUSES.has(nextStatus)) {
        return res.status(400).json({
          success: false,
          message: "Status must be either 'Approved' or 'Changes Requested'."
        });
      }

      const cleanFeedback = typeof feedback === 'string' ? feedback.trim() : '';

      if (nextStatus === 'Changes Requested' && !cleanFeedback) {
        return res.status(400).json({
          success: false,
          message: 'Feedback is mandatory when requesting changes.'
        });
      }

      const storedFeedback = cleanFeedback || null;

      db.prepare(`
        UPDATE submissions
        SET status = ?, feedback = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(nextStatus, storedFeedback, submissionId);

      const updated = db
        .prepare('SELECT * FROM submissions WHERE id = ?')
        .get(submissionId);

      return res.status(200).json({
        success: true,
        message: 'Submission reviewed successfully',
        data: updated
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = {
  createSubmissionsRouter,
  validateGitHubUrl
};
