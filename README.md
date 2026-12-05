# ReviewFlow — Client Deliverable Review Tracker

ReviewFlow is a full-stack web application where developers submit GitHub project links for review and reviewers evaluate deliverables by approving them or requesting changes with mandatory feedback.

---

## Problem Statement

Remote development teams frequently share GitHub repository links across chat channels, making it difficult to track which deliverables are awaiting review, approved, or awaiting revisions. ReviewFlow centralizes project submissions, review decisions, and actionable feedback in one persistent workspace.

---

## Features

### Developer Dashboard (`/index.html`)
- Submit a new deliverable with **Project Title**, **GitHub Repository URL**, and **Project Summary**.
- Client-side and server-side validation for required fields and valid `github.com/owner/repo` URLs.
- Automatic assignment of **`Pending`** status on every new submission.
- Live summary counters (`Total Submissions`, `Pending Review`, `Approved`, `Changes Requested`).
- Submission history table showing statuses, clickable repository links, timestamps, and reviewer feedback.

### Reviewer Dashboard (`/reviewer.html`)
- View all submitted deliverables with live status summary cards.
- Search submissions by project title and filter by status (`All`, `Pending`, `Approved`, `Changes Requested`).
- One-click **Approve** action.
- **Request Changes** modal enforcing mandatory reviewer feedback before saving.
- **View** modal for inspecting full project summaries, repository links, timestamps, and feedback.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (Fetch API) |
| Backend | Node.js, Express.js, CORS |
| Database | SQLite (`better-sqlite3`) |
| Testing | Node.js built-in test runner script (`tests/api.test.js`) |
| Version Control | Git & GitHub |

---

## Folder Structure

```text
Client Deliverable Review Tracker/
├── backend/
│   ├── database/
│   │   └── review_tracker.db      # SQLite database (auto-created & seeded on first run)
│   ├── routes/
│   │   └── submissions.js         # REST API route handlers & validation
│   ├── database.js                # SQLite schema & initialization
│   └── server.js                  # Express server & static frontend hosting
├── frontend/
│   ├── css/
│   │   └── style.css              # Responsive dashboard styling
│   ├── js/
│   │   ├── developer.js           # Developer dashboard logic
│   │   └── reviewer.js            # Reviewer dashboard logic
│   ├── index.html                 # Developer Dashboard UI
│   └── reviewer.html              # Reviewer Dashboard UI
├── tests/
│   ├── api.test.js                # Automated API & persistence tests
│   └── test-log.md                # Test results & documented bug fixes
├── .gitignore
├── package.json
└── README.md
```

---

## Installation & Running Locally

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended; verified on v22.14.0)
- npm

### Setup Steps
1. Clone or open the repository folder:
   ```bash
   cd "Client Deliverable Review Tracker"
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
   For development auto-reload with `nodemon`:
   ```bash
   npm run dev
   ```
4. Open the application in your browser:
   - **Developer Dashboard:** `http://localhost:3000/index.html`
   - **Reviewer Dashboard:** `http://localhost:3000/reviewer.html`

---

## REST API Documentation

### 1. Create Submission
- **Endpoint:** `POST /api/submissions`
- **Request Body:**
  ```json
  {
    "project_title": "Portfolio Website",
    "github_url": "https://github.com/example/portfolio",
    "summary": "My personal portfolio website"
  }
  ```
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Submission created successfully",
    "status": "Pending",
    "data": {
      "id": 4,
      "project_title": "Portfolio Website",
      "github_url": "https://github.com/example/portfolio",
      "summary": "My personal portfolio website",
      "status": "Pending",
      "feedback": null,
      "created_at": "2026-12-05 07:45:00",
      "updated_at": "2026-12-05 07:45:00"
    }
  }
  ```
- **Validation Errors (`400 Bad Request`):** Returned if title, summary, or GitHub URL is missing/invalid.

### 2. Fetch All Submissions
- **Endpoint:** `GET /api/submissions`
- **Optional Query Parameters:** `?status=Pending&search=portfolio`
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": 1,
        "project_title": "Portfolio Website",
        "github_url": "https://github.com/example/portfolio-website",
        "summary": "...",
        "status": "Pending",
        "feedback": null,
        "created_at": "2026-12-05 07:44:50",
        "updated_at": "2026-12-05 07:44:50"
      }
    ]
  }
  ```

### 3. Review Submission
- **Endpoint:** `PATCH /api/submissions/:id/review`
- **Request Body (Approve):**
  ```json
  {
    "status": "Approved",
    "feedback": ""
  }
  ```
- **Request Body (Request Changes):**
  ```json
  {
    "status": "Changes Requested",
    "feedback": "Please improve the responsive design."
  }
  ```
- **Validation Rules:**
  - `status` must be `'Approved'` or `'Changes Requested'`.
  - `feedback` is mandatory (non-empty after trimming) when `status` is `'Changes Requested'`.
  - `:id` must correspond to an existing submission (`404 Not Found` otherwise).

---

## Database Schema

Database file: `backend/database/review_tracker.db`  
Table: `submissions`

| Column | Type | Constraints |
|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` |
| `project_title` | `TEXT` | `NOT NULL` |
| `github_url` | `TEXT` | `NOT NULL` |
| `summary` | `TEXT` | `NOT NULL` |
| `status` | `TEXT` | `NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Changes Requested'))` |
| `feedback` | `TEXT` | `DEFAULT NULL` |
| `created_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` |

On first startup when `submissions` is empty, `backend/database.js` seeds 3 sample deliverables (`Portfolio Website`, `E-commerce Storefront`, `Real-Time Chat App`).

---

## Testing

Run the automated test suite covering all validation rules, API endpoints, and SQLite server-restart persistence:

```bash
npm test
```

See [tests/test-log.md](tests/test-log.md) for the complete test log and documented bug fixes.
