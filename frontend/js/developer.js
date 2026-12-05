const API_BASE = '/api/submissions';

const form = document.getElementById('submissionForm');
const titleInput = document.getElementById('projectTitle');
const urlInput = document.getElementById('githubUrl');
const summaryInput = document.getElementById('projectSummary');
const submitBtn = document.getElementById('submitBtn');
const refreshBtn = document.getElementById('refreshBtn');

const titleError = document.getElementById('titleError');
const urlError = document.getElementById('urlError');
const summaryError = document.getElementById('summaryError');
const formAlert = document.getElementById('formAlert');

const statTotal = document.getElementById('statTotal');
const statPending = document.getElementById('statPending');
const statApproved = document.getElementById('statApproved');
const statChanges = document.getElementById('statChanges');
const submissionsBody = document.getElementById('submissionsBody');
const submissionCountBadge = document.getElementById('submissionCountBadge');
const toastEl = document.getElementById('toast');

let toastTimer = null;

function showToast(message, type = 'success') {
  toastEl.textContent = message;
  toastEl.className = `toast toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 3500);
}

function clearFormErrors() {
  titleError.textContent = '';
  urlError.textContent = '';
  summaryError.textContent = '';
  titleInput.classList.remove('input-invalid');
  urlInput.classList.remove('input-invalid');
  summaryInput.classList.remove('input-invalid');
  formAlert.classList.add('hidden');
  formAlert.textContent = '';
}

function showFormAlert(message, type = 'error') {
  formAlert.textContent = message;
  formAlert.className = `alert alert-${type}`;
}

function isValidGitHubUrlClient(value) {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      return false;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    return parts.length >= 2;
  } catch {
    return false;
  }
}

function validateForm() {
  clearFormErrors();
  let isValid = true;

  if (!titleInput.value.trim()) {
    titleError.textContent = 'Project title is required.';
    titleInput.classList.add('input-invalid');
    isValid = false;
  }

  const rawUrl = urlInput.value.trim();
  if (!rawUrl) {
    urlError.textContent = 'GitHub repository URL is required.';
    urlInput.classList.add('input-invalid');
    isValid = false;
  } else if (!isValidGitHubUrlClient(rawUrl)) {
    urlError.textContent = 'Enter a valid GitHub repository URL (e.g., https://github.com/owner/repo).';
    urlInput.classList.add('input-invalid');
    isValid = false;
  }

  if (!summaryInput.value.trim()) {
    summaryError.textContent = 'Project summary is required.';
    summaryInput.classList.add('input-invalid');
    isValid = false;
  }

  return isValid;
}

function formatDate(dateString) {
  if (!dateString) return '—';
  const normalized = dateString.includes('T') ? dateString : `${dateString.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function createStatusBadge(status) {
  const badge = document.createElement('span');
  badge.textContent = status;
  if (status === 'Approved') {
    badge.className = 'badge badge-approved';
  } else if (status === 'Changes Requested') {
    badge.className = 'badge badge-changes';
  } else {
    badge.className = 'badge badge-pending';
  }
  return badge;
}

function formatRepoLabel(url) {
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\//, '');
  } catch {
    return url;
  }
}

function updateStats(submissions) {
  const total = submissions.length;
  const pending = submissions.filter((s) => s.status === 'Pending').length;
  const approved = submissions.filter((s) => s.status === 'Approved').length;
  const changes = submissions.filter((s) => s.status === 'Changes Requested').length;

  statTotal.textContent = String(total);
  statPending.textContent = String(pending);
  statApproved.textContent = String(approved);
  statChanges.textContent = String(changes);
  submissionCountBadge.textContent = `${total} ${total === 1 ? 'item' : 'items'}`;
}

function renderSubmissions(submissions) {
  submissionsBody.innerHTML = '';

  if (!submissions.length) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 5;
    emptyCell.className = 'empty-cell';
    emptyCell.textContent = 'No project submissions yet. Submit your first deliverable above!';
    emptyRow.appendChild(emptyCell);
    submissionsBody.appendChild(emptyRow);
    return;
  }

  for (const item of submissions) {
    const tr = document.createElement('tr');

    // Project column
    const projectTd = document.createElement('td');
    const titleDiv = document.createElement('div');
    titleDiv.className = 'project-title-cell';
    titleDiv.textContent = item.project_title;
    const summaryDiv = document.createElement('div');
    summaryDiv.className = 'project-summary-cell';
    summaryDiv.textContent = item.summary;
    summaryDiv.title = item.summary;
    projectTd.appendChild(titleDiv);
    projectTd.appendChild(summaryDiv);

    // Repository column
    const repoTd = document.createElement('td');
    const repoLink = document.createElement('a');
    repoLink.href = item.github_url;
    repoLink.target = '_blank';
    repoLink.rel = 'noopener noreferrer';
    repoLink.className = 'repo-link';
    repoLink.textContent = formatRepoLabel(item.github_url);
    repoTd.appendChild(repoLink);

    // Status column
    const statusTd = document.createElement('td');
    statusTd.appendChild(createStatusBadge(item.status));

    // Feedback column
    const feedbackTd = document.createElement('td');
    feedbackTd.className = 'feedback-cell';
    if (item.feedback) {
      feedbackTd.textContent = item.feedback;
    } else {
      const emptySpan = document.createElement('span');
      emptySpan.className = 'feedback-empty';
      emptySpan.textContent =
        item.status === 'Approved' ? 'Project successfully reviewed.' : 'Awaiting review';
      feedbackTd.appendChild(emptySpan);
    }

    // Submitted column
    const dateTd = document.createElement('td');
    dateTd.className = 'date-cell';
    dateTd.textContent = formatDate(item.created_at);

    tr.appendChild(projectTd);
    tr.appendChild(repoTd);
    tr.appendChild(statusTd);
    tr.appendChild(feedbackTd);
    tr.appendChild(dateTd);
    submissionsBody.appendChild(tr);
  }
}

async function loadSubmissions() {
  try {
    const response = await fetch(API_BASE);
    const payload = await response.json();

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'Failed to load submissions.');
    }

    const items = payload.data || [];
    updateStats(items);
    renderSubmissions(items);
  } catch (err) {
    submissionsBody.innerHTML = '';
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'empty-cell';
    td.textContent = err.message || 'Unable to connect to the server.';
    tr.appendChild(td);
    submissionsBody.appendChild(tr);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!validateForm()) return;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting...';

  try {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_title: titleInput.value.trim(),
        github_url: urlInput.value.trim(),
        summary: summaryInput.value.trim()
      })
    });

    const payload = await response.json();

    if (!response.ok || !payload.success) {
      showFormAlert(payload.message || 'Submission could not be saved.', 'error');
      return;
    }

    form.reset();
    clearFormErrors();
    showToast('Project submitted with Pending status!', 'success');
    await loadSubmissions();
  } catch (err) {
    showFormAlert(err.message || 'Network error while submitting project.', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Project';
  }
});

refreshBtn.addEventListener('click', () => {
  loadSubmissions();
});

loadSubmissions();
