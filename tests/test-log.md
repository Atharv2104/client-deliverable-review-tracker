# ReviewFlow Test Log

**Project:** ReviewFlow – Client Deliverable Review Tracker  
**Automated Test Command:** `npm test` (`node tests/api.test.js`)  
**Result:** 10 / 10 tests passed

---

## Mandatory Test Results

### Test 1: Reject Empty Project Title
- **Endpoint:** `POST /api/submissions`
- **Input:** `{ "project_title": "   ", "github_url": "https://github.com/example/portfolio", "summary": "Valid summary" }`
- **Expected:** HTTP `400 Bad Request` with `{ "success": false }`
- **Result:** **PASS**

### Test 2: Reject Empty Project Summary
- **Endpoint:** `POST /api/submissions`
- **Input:** `{ "project_title": "Valid Title", "github_url": "https://github.com/example/portfolio", "summary": "" }`
- **Expected:** HTTP `400 Bad Request` with `{ "success": false }`
- **Result:** **PASS**

### Test 3: Invalid GitHub URLs Are Rejected
- **Endpoint:** `POST /api/submissions`
- **Inputs Tested:**
  - `https://example.com/test` (non-GitHub host)
  - `not-a-valid-url` (malformed URL)
  - `https://github.com/only-owner` (missing repository segment)
  - `https://github.com.evil.com/owner/repo` (spoofed domain)
  - `ftp://github.com/owner/repo` (unsupported protocol)
- **Expected:** HTTP `400 Bad Request` for every invalid URL
- **Result:** **PASS**

### Test 4: Valid Submission Created with Automatic Pending Status
- **Endpoint:** `POST /api/submissions`
- **Input:** Valid `project_title`, `github_url`, `summary` (and an attempted client override `"status": "Approved"`)
- **Expected:** HTTP `201 Created`, server ignores client status and stores `"Pending"`
- **Result:** **PASS**

### Test 5: Fetch All Submissions
- **Endpoint:** `GET /api/submissions`
- **Expected:** HTTP `200 OK`, returns `{ "success": true, "data": [...] }` containing saved submissions
- **Result:** **PASS**

### Test 6: Approve Submission Is Saved
- **Endpoint:** `PATCH /api/submissions/1/review`
- **Input:** `{ "status": "Approved", "feedback": "" }`
- **Expected:** HTTP `200 OK`, status updated to `"Approved"` in SQLite
- **Result:** **PASS**

### Test 7: Feedback Is Mandatory When Requesting Changes
- **Endpoint:** `PATCH /api/submissions/1/review`
- **Input:** `{ "status": "Changes Requested", "feedback": "   " }`
- **Expected:** HTTP `400 Bad Request` rejecting empty/whitespace-only feedback
- **Result:** **PASS**

### Test 8: Request Changes With Feedback Succeeds
- **Endpoint:** `PATCH /api/submissions/1/review`
- **Input:** `{ "status": "Changes Requested", "feedback": "Please improve the responsive design on mobile viewports." }`
- **Expected:** HTTP `200 OK`, status updated to `"Changes Requested"` and feedback persisted
- **Result:** **PASS**

### Test 9: Invalid Status and Non-Existent Submission ID Handling
- **Endpoint:** `PATCH /api/submissions/:id/review`
- **Inputs:** Invalid status `"Rejected"` (`400 Bad Request`) and missing ID `9999` (`404 Not Found`)
- **Expected:** Appropriate HTTP `400` and `404` JSON error responses
- **Result:** **PASS**

### Test 10: Data Persists After Server Restart
- **Action:** Submitted and reviewed a record on Server Instance 1, closed the HTTP server and SQLite connection, started a new Server Instance 2 against the same `.db` file, and called `GET /api/submissions`.
- **Expected:** Previously submitted and reviewed record remains available with exact `status` and `feedback`.
- **Result:** **PASS**

---

## Documented Bugs & Fixes

### Bug 1: Whitespace-Only Feedback & Naive GitHub URL Checks
- **Issue:** A naive check such as `if (!feedback)` accepts whitespace-only strings like `"   "` when requesting changes, and a simple substring check like `url.includes("github.com")` mistakenly accepts spoofed or non-repository URLs such as `https://example.com/github.com` or `https://github.com/username`.
- **Fix:**
  - Trimmed all incoming strings (`feedback.trim()`) on both client (`frontend/js/reviewer.js`) and server (`backend/routes/submissions.js`) before enforcing mandatory feedback for `"Changes Requested"`.
  - Replaced substring checks with `validateGitHubUrl()` using the native `URL` parser to enforce `http:`/`https:` protocol, exact `github.com` / `www.github.com` hostname, and at least two pathname segments (`owner/repository`).

### Bug 2: SQLite `CURRENT_TIMESTAMP` UTC Date Parsing in Browsers
- **Issue:** SQLite's `CURRENT_TIMESTAMP` stores UTC timestamps in `YYYY-MM-DD HH:MM:SS` format without a timezone suffix, which browsers can misinterpret as local time or reject as an invalid date.
- **Fix:** Normalized timestamp strings in `formatDate()` (`frontend/js/developer.js` and `frontend/js/reviewer.js`) to ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`) before passing them to `new Date()`.
