// main.js — wires DOM events to state changes and API calls.
// Every interaction follows: event -> API call -> setState() -> render (subscribed below).
import { api, ApiError } from './api.js';
import { state, setState, setFilters, subscribe, resetState, DEFAULT_FILTERS } from './state.js';
import { renderAll, showFieldErrors, LABELS } from './render.js';

const $ = (id) => document.getElementById(id);
subscribe(renderAll);

let listSeq = 0; // ignores out-of-order responses when the user types quickly
let flashTimer;

function flash(message, kind = 'ok') {
  clearTimeout(flashTimer);
  setState({ flash: { message, kind } });
  flashTimer = setTimeout(() => setState({ flash: null }), 6000);
}

// ---------- data loading ----------
async function loadRequests() {
  const seq = ++listSeq;
  setState({ loading: true, error: null });
  try {
    const { items, total } = await api.listRequests(state.filters);
    if (seq !== listSeq) return;
    setState({ requests: items, totalVisible: total, loading: false });
  } catch (err) {
    if (seq !== listSeq) return;
    setState({ requests: [], loading: false, error: err.message });
  }
}

async function loadSummary() {
  try {
    setState({ summary: await api.summary() });
  } catch { /* the board shows the error */ }
}

async function selectRequest(id) {
  if (id == null) { setState({ selectedId: null, selected: null }); return; }
  try {
    const selected = await api.getRequest(id);
    setState({ selectedId: id, selected });
    $('detail').focus();
  } catch (err) {
    flash(err.message, 'error');
  }
}

async function refreshAll() {
  await Promise.all([loadRequests(), loadSummary(), state.selectedId ? selectRequest(state.selectedId) : null]);
}

async function startSession(user) {
  setState({ user, filters: { ...DEFAULT_FILTERS } });
  $('filters').reset();
  if (user.role === 'manager') {
    try { setState({ technicians: await api.technicians() }); } catch { /* assign list stays empty */ }
  }
  await Promise.all([loadRequests(), loadSummary()]);
  $('main').focus();
}

// ---------- login / logout ----------
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const errBox = $('login-error');
  errBox.hidden = true;
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    const user = await api.login(form.username.value, form.password.value);
    form.reset();
    await startSession(user);
  } catch (err) {
    errBox.textContent = err.message;
    errBox.hidden = false;
  } finally {
    button.disabled = false;
  }
});

$('logout-btn').addEventListener('click', async () => {
  try { await api.logout(); } catch { /* already logged out */ }
  resetState();
  $('login-username').focus();
});

window.addEventListener('ffh:unauthorized', () => {
  if (state.user) {
    resetState();
    flash('Your session has ended. Please sign in again.', 'error');
  }
});

// ---------- J1: filters ----------
let searchTimer;
$('filters').addEventListener('input', (e) => {
  const { name, value } = e.target;
  if (!name) return;
  setFilters({ [name]: value });
  clearTimeout(searchTimer);
  // debounce typing in the search box; selects apply immediately
  searchTimer = setTimeout(loadRequests, name === 'q' ? 250 : 0);
});
$('filters').addEventListener('submit', (e) => e.preventDefault());
$('filters').addEventListener('reset', () => {
  setTimeout(() => { setFilters({ ...DEFAULT_FILTERS }); loadRequests(); }, 0);
});

// Click anywhere on a row (or press Enter on its #id button) to inspect it.
$('board-body').addEventListener('click', (e) => {
  const row = e.target.closest('tr[data-id]');
  if (row) selectRequest(Number(row.dataset.id));
});
$('close-detail-btn').addEventListener('click', () => {
  const id = state.selectedId;
  selectRequest(null);
  const btn = document.querySelector(`.row-link[data-id="${id}"]`);
  if (btn) btn.focus();
});

// ---------- J3: actions in the detail panel ----------
async function runAction(fn, successMessage) {
  const errBox = $('action-error');
  errBox.hidden = true;
  try {
    const updated = await fn();
    if (updated) setState({ selected: updated });
    flash(successMessage);
    await Promise.all([loadRequests(), loadSummary()]);
  } catch (err) {
    errBox.textContent = err instanceof ApiError && err.details.length ? err.details.map((d) => d.message).join(' ') : err.message;
    errBox.hidden = false;
  }
}

$('detail-actions').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const id = state.selectedId;
  if (form.dataset.action === 'assign') {
    const techId = Number(form.technician_id.value);
    const tech = state.technicians.find((t) => t.id === techId);
    runAction(() => api.assign(id, techId), `Request #${id} assigned to ${tech ? tech.display_name : 'technician'}.`);
  }
  if (form.dataset.action === 'resolve') {
    runAction(() => api.changeStatus(id, 'resolved', form.note.value), `Request #${id} marked resolved.`);
  }
});

$('detail-actions').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = state.selectedId;
  const action = btn.dataset.action;
  if (action === 'start') runAction(() => api.changeStatus(id, 'in_progress'), `Work started on request #${id}.`);
  if (action === 'close') runAction(() => api.changeStatus(id, 'closed'), `Request #${id} closed.`);
  if (action === 'reopen') runAction(() => api.changeStatus(id, 'assigned', 'Reopened by manager'), `Request #${id} reopened.`);
  if (action === 'withdraw') {
    // two-step confirmation without a blocking browser dialog
    if (btn.dataset.confirm !== 'yes') {
      btn.dataset.confirm = 'yes';
      btn.textContent = 'Press again to confirm withdrawal';
      return;
    }
    runAction(async () => {
      await api.withdraw(id);
      setState({ selectedId: null, selected: null });
      return null;
    }, `Request #${id} withdrawn.`);
  }
});

// ---------- J2: report a problem ----------
const dialog = $('report-dialog');
const reportForm = $('report-form');

$('open-report-btn').addEventListener('click', () => {
  reportForm.reset();
  showFieldErrors(reportForm, []);
  $('report-error').hidden = true;
  $('r-description-count').textContent = '0 / 500';
  dialog.showModal();
  $('r-location').focus();
});
$('cancel-report-btn').addEventListener('click', () => dialog.close());
$('r-description').addEventListener('input', (e) => {
  $('r-description-count').textContent = `${e.target.value.trim().length} / 500`;
});

reportForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(reportForm));
  const errBox = $('report-error');
  errBox.hidden = true;
  const button = reportForm.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    const created = await api.createRequest(data);
    dialog.close();
    const hours = created.deadline_hours;
    const window_ = hours >= 48 ? `${hours / 24} days` : `${hours} hours`;
    flash(`Request #${created.id} received — Priority: ${LABELS.priority[created.priority_level]} (score ${created.priority_score}), fix within ${window_}.`);
    await refreshAll();
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      showFieldErrors(reportForm, err.details);
      errBox.textContent = 'Please correct the highlighted fields.';
    } else {
      errBox.textContent = err.message;
    }
    errBox.hidden = false;
  } finally {
    button.disabled = false;
  }
});

// ---------- start: restore an existing session after page reload ----------
(async function init() {
  try {
    const user = await api.me();
    await startSession(user);
  } catch {
    setState({ user: null });
    renderAll(state);
  }
})();
