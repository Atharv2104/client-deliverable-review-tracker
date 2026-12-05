const API_BASE = '/api/submissions';

const statTotal = document.getElementById('statTotal');
const statPending = document.getElementById('statPending');
const statApproved = document.getElementById('statApproved');
const statChanges = document.getElementById('statChanges');

const searchInput = document.getElementById('searchInput');
const filterButtons = document.querySelectorAll('.filter-btn');
const refreshBtn = document.getElementById('refreshBtn');
const reviewerBody = document.getElementById('reviewerBody');
const submissionCountBadge = document.getElementById('submissionCountBadge');

// Request Changes Modal Elements
const feedbackModal = document.getElementById('feedbackModal');
const feedbackForm = document.getElementById('feedbackForm');
const modalProjectName = document.getElementById('modalProjectName');
const modalSummaryPreview = document.getElementById('modalSummaryPreview');
const feedbackInput = document.getElementById('feedbackInput');
const feedbackError = document.getElementById('feedbackError');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelModalBtn = document.getElementById('cancelModalBtn');
const submitFeedbackBtn = document.getElementById('submitFeedbackBtn');

// Details Modal Elements
const detailsModal = document.getElementById('detailsModal');
const detailsTitle = document.getElementById('detailsTitle');
const detailsMeta = document.getElementById('detailsMeta');
const detailsStatus = document.getElementById('detailsStatus');
const detailsRepo = document.getElementById('detailsRepo');
const detailsSummary = document.getElementById('detailsSummary');
const detailsFeedback = document.getElementById('detailsFeedback');
const closeDetailsBtn = document.getElementById('closeDetailsBtn');
const doneDetailsBtn = document.getElementById('doneDetailsBtn');

const toastEl = document.getElementById('toast');

let allSubmissions = [];
let activeStatusFilter = 'All';
let activeSearchQuery = '';
let activeReviewTargetId = null;
let toastTimer = null;

function showToast(message, type = 'success') {
  toastEl.textContent = message;
  toastEl.className = `toast toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 3500);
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

function formatRepoLabel(url) {
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\//, '');
  } catch {
    return url;
  }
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

function updateStats(submissions) {
  const total = submissions.length;
  const pending = submissions.filter((s) => s.status === 'Pending').length;
  const approved = submissions.filter((s) => s.status === 'Approved').length;
  const changes = submissions.filter((s) => s.status === 'Changes Requested').length;

  statTotal.textContent = String(total);
  statPending.textContent = String(pending);
  statApproved.textContent = String(approved);
  statChanges.textContent = String(changes);
}

function getFilteredSubmissions() {
  return allSubmissions.filter((item) => {
    const matchesStatus =
      activeStatusFilter === 'All' || item.status === activeStatusFilter;
    const matchesSearch =
      !activeSearchQuery ||
      item.project_title.toLowerCase().includes(activeSearchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });
}

function openFeedbackModal(submission) {
  activeReviewTargetId = submission.id;
  modalProjectName.textContent = submission.project_title;
  modalSummaryPreview.textContent = submission.summary;
  feedbackInput.value = submission.feedback || '';
  feedbackError.textContent = '';
  feedbackInput.classList.remove('input-invalid');
  feedbackModal.classList.remove('hidden');
  feedbackInput.focus();
}

function closeFeedbackModal() {
  activeReviewTargetId = null;
  feedbackModal.classList.add('hidden');
  feedbackForm.reset();
  feedbackError.textContent = '';
  feedbackInput.classList.remove('input-invalid');
}

function openDetailsModal(submission) {
  detailsTitle.textContent = submission.project_title;
  detailsMeta.textContent = `Submitted ${formatDate(submission.created_at)} • Last updated ${formatDate(submission.updated_at)}`;
  detailsStatus.innerHTML = '';
  detailsStatus.appendChild(createStatusBadge(submission.status));
  detailsRepo.href = submission.github_url;
  detailsRepo.textContent = submission.github_url;
  detailsSummary.textContent = submission.summary;
  detailsFeedback.textContent =
    submission.feedback ||
    (submission.status === 'Approved' ? 'Project successfully reviewed.' : 'No feedback added yet.');
  detailsModal.classList.remove('hidden');
}

function closeDetailsModal() {
  detailsModal.classList.add('hidden');
}

async function submitReview(id, status, feedback = '') {
  const response = await fetch(`${API_BASE}/${id}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, feedback })
  });

  const payload = await response.json();
  if (!response.ok || !payload.success) {
    throw new Error(payload.message || 'Failed to update review.');
  }
  return payload.data;
}

async function handleApprove(submission, buttonEl) {
  buttonEl.disabled = true;
  buttonEl.textContent = 'Approving...';

  try {
    await submitReview(submission.id, 'Approved', '');
    showToast(`Approved "${submission.project_title}".`, 'success');
    await loadSubmissions();
  } catch (err) {
    showToast(err.message || 'Unable to approve submission.', 'error');
    buttonEl.disabled = false;
    buttonEl.textContent = 'Approve';
  }
}

function renderTable() {
  const filtered = getFilteredSubmissions();
  submissionCountBadge.textContent = `${filtered.length} ${filtered.length === 1 ? 'item' : 'items'}`;
  reviewerBody.innerHTML = '';

  if (!filtered.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'empty-cell';
    td.textContent = allSubmissions.length
      ? 'No submissions match your search or status filter.'
      : 'No submissions available for review.';
    tr.appendChild(td);
    reviewerBody.appendChild(tr);
    return;
  }

  for (const item of filtered) {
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
        item.status === 'Approved' ? 'Project successfully reviewed.' : '—';
      feedbackTd.appendChild(emptySpan);
    }

    // Updated date column
    const dateTd = document.createElement('td');
    dateTd.className = 'date-cell';
    dateTd.textContent = formatDate(item.updated_at || item.created_at);

    // Actions column
    const actionsTd = document.createElement('td');
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'actions-cell';

    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.className = 'btn btn-success btn-sm';
    approveBtn.textContent = 'Approve';
    approveBtn.disabled = item.status === 'Approved';
    approveBtn.addEventListener('click', () => handleApprove(item, approveBtn));

    const changesBtn = document.createElement('button');
    changesBtn.type = 'button';
    changesBtn.className = 'btn btn-outline-danger btn-sm';
    changesBtn.textContent = 'Request Changes';
    changesBtn.addEventListener('click', () => openFeedbackModal(item));

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'btn btn-secondary btn-sm';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', () => openDetailsModal(item));

    actionsWrap.appendChild(approveBtn);
    actionsWrap.appendChild(changesBtn);
    actionsWrap.appendChild(viewBtn);
    actionsTd.appendChild(actionsWrap);

    tr.appendChild(projectTd);
    tr.appendChild(repoTd);
    tr.appendChild(statusTd);
    tr.appendChild(feedbackTd);
    tr.appendChild(dateTd);
    tr.appendChild(actionsTd);

    reviewerBody.appendChild(tr);
  }
}

async function loadSubmissions() {
  try {
    const response = await fetch(API_BASE);
    const payload = await response.json();

    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'Failed to load submissions.');
    }

    allSubmissions = payload.data || [];
    updateStats(allSubmissions);
    renderTable();
  } catch (err) {
    reviewerBody.innerHTML = '';
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'empty-cell';
    td.textContent = err.message || 'Unable to connect to the server.';
    tr.appendChild(td);
    reviewerBody.appendChild(tr);
  }
}

// Search & Filter Listeners
searchInput.addEventListener('input', (event) => {
  activeSearchQuery = event.target.value.trim();
  renderTable();
});

filterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    filterButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeStatusFilter = btn.dataset.status;
    renderTable();
  });
});

refreshBtn.addEventListener('click', () => {
  loadSubmissions();
});

// Modal Event Listeners
feedbackForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activeReviewTargetId) return;

  const feedback = feedbackInput.value.trim();
  if (!feedback) {
    feedbackError.textContent = 'Feedback is mandatory when requesting changes.';
    feedbackInput.classList.add('input-invalid');
    feedbackInput.focus();
    return;
  }

  submitFeedbackBtn.disabled = true;
  submitFeedbackBtn.textContent = 'Saving...';

  try {
    await submitReview(activeReviewTargetId, 'Changes Requested', feedback);
    closeFeedbackModal();
    showToast('Changes requested and feedback saved.', 'success');
    await loadSubmissions();
  } catch (err) {
    feedbackError.textContent = err.message || 'Failed to submit feedback.';
    feedbackInput.classList.add('input-invalid');
  } finally {
    submitFeedbackBtn.disabled = false;
    submitFeedbackBtn.textContent = 'Submit Review';
  }
});

closeModalBtn.addEventListener('click', closeFeedbackModal);
cancelModalBtn.addEventListener('click', closeFeedbackModal);
feedbackModal.addEventListener('click', (event) => {
  if (event.target === feedbackModal) closeFeedbackModal();
});

closeDetailsBtn.addEventListener('click', closeDetailsModal);
doneDetailsBtn.addEventListener('click', closeDetailsModal);
detailsModal.addEventListener('click', (event) => {
  if (event.target === detailsModal) closeDetailsModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!feedbackModal.classList.contains('hidden')) closeFeedbackModal();
    if (!detailsModal.classList.contains('hidden')) closeDetailsModal();
  }
});

loadSubmissions();
