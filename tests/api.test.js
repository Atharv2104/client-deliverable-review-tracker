const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../backend/server');

async function startTestServer(dbPath, skipSeed = true) {
  const { app, db } = createApp({ dbPath, skipSeed });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { server, db, baseUrl };
}

async function stopTestServer(server, db) {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  db.close();
}

async function runTests() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reviewflow-test-'));
  const testDbPath = path.join(tempDir, 'test_review_tracker.db');
  const results = [];

  function record(name, fn) {
    return { name, fn };
  }

  let serverCtx = await startTestServer(testDbPath, true);

  const testCases = [
    record('Reject empty project title', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_title: '   ',
          github_url: 'https://github.com/example/portfolio',
          summary: 'Valid summary'
        })
      });
      const body = await res.json();
      assert.equal(res.status, 400);
      assert.equal(body.success, false);
    }),

    record('Reject empty project summary', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_title: 'Valid Title',
          github_url: 'https://github.com/example/portfolio',
          summary: ''
        })
      });
      const body = await res.json();
      assert.equal(res.status, 400);
      assert.equal(body.success, false);
    }),

    record('Reject invalid and non-GitHub URLs', async () => {
      const badUrls = [
        'https://example.com/test',
        'not-a-valid-url',
        'https://github.com/only-owner',
        'https://github.com.evil.com/owner/repo',
        'ftp://github.com/owner/repo'
      ];

      for (const badUrl of badUrls) {
        const res = await fetch(`${serverCtx.baseUrl}/api/submissions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project_title: 'URL Test Project',
            github_url: badUrl,
            summary: 'Testing invalid GitHub URL validation'
          })
        });
        const body = await res.json();
        assert.equal(res.status, 400, `Expected 400 for URL: ${badUrl}`);
        assert.equal(body.success, false);
      }
    }),

    record('Create valid submission with automatic Pending status', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_title: 'Portfolio Website',
          github_url: 'https://github.com/example/portfolio',
          summary: 'Personal portfolio website built with HTML, CSS, and JavaScript.',
          status: 'Approved' // Should be ignored by server
        })
      });
      const body = await res.json();
      assert.equal(res.status, 201);
      assert.equal(body.success, true);
      assert.equal(body.status, 'Pending');
      assert.equal(body.data.status, 'Pending');
      assert.equal(body.data.project_title, 'Portfolio Website');
    }),

    record('Fetch all submissions via GET /api/submissions', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions`);
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(Array.isArray(body.data), true);
      assert.equal(body.data.length, 1);
      assert.equal(body.data[0].project_title, 'Portfolio Website');
    }),

    record('Approve submission via PATCH /api/submissions/:id/review', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions/1/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Approved',
          feedback: ''
        })
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.status, 'Approved');
    }),

    record('Reject Changes Requested without mandatory feedback', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions/1/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Changes Requested',
          feedback: '   '
        })
      });
      const body = await res.json();
      assert.equal(res.status, 400);
      assert.equal(body.success, false);
    }),

    record('Accept Changes Requested with valid feedback', async () => {
      const res = await fetch(`${serverCtx.baseUrl}/api/submissions/1/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Changes Requested',
          feedback: 'Please improve the responsive design on mobile viewports.'
        })
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.status, 'Changes Requested');
      assert.equal(
        body.data.feedback,
        'Please improve the responsive design on mobile viewports.'
      );
    }),

    record('Reject invalid review status and non-existent ID', async () => {
      const badStatusRes = await fetch(`${serverCtx.baseUrl}/api/submissions/1/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Rejected', feedback: 'Nope' })
      });
      assert.equal(badStatusRes.status, 400);

      const missingRes = await fetch(`${serverCtx.baseUrl}/api/submissions/9999/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Approved', feedback: '' })
      });
      assert.equal(missingRes.status, 404);
    }),

    record('Persist data in SQLite across full server restart', async () => {
      // Stop first server instance completely
      await stopTestServer(serverCtx.server, serverCtx.db);

      // Start fresh server instance pointing to same SQLite file
      serverCtx = await startTestServer(testDbPath, true);

      const res = await fetch(`${serverCtx.baseUrl}/api/submissions`);
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.data.length, 1);
      assert.equal(body.data[0].project_title, 'Portfolio Website');
      assert.equal(body.data[0].status, 'Changes Requested');
      assert.equal(
        body.data[0].feedback,
        'Please improve the responsive design on mobile viewports.'
      );
    })
  ];

  try {
    for (const tc of testCases) {
      await tc.fn();
      results.push({ name: tc.name, passed: true });
      console.log(`PASS: ${tc.name}`);
    }
    console.log(`\nAll ${results.length} API & persistence tests passed.`);
  } finally {
    await stopTestServer(serverCtx.server, serverCtx.db);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
