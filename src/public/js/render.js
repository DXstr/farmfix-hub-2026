// render.js — turns the state object into DOM. Never builds HTML from strings:
// all server data is inserted with textContent, so stored text such as "<script>" is shown, not executed (XSS control).
import { resultCountLabel, availableActions } from './state.js';

const $ = (id) => document.getElementById(id);

export const LABELS = {
  asset_type: {
    irrigation_pump: 'Irrigation pump', valve: 'Valve', soil_sensor: 'Soil sensor', weather_sensor: 'Weather sensor',
    gateway: 'Gateway', machinery: 'Machinery', other: 'Other',
  },
  status: { new: 'New', assigned: 'Assigned', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' },
  priority: { critical: 'Critical', high: 'High', normal: 'Normal', low: 'Low' },
  stage: { seedling: 'Seedling', vegetative: 'Vegetative', flowering: 'Flowering', harvest: 'Harvest' },
  urgency: { low: 'Low', medium: 'Medium', high: 'High' },
  role: { manager: 'Manager', technician: 'Technician', requester: 'Requester' },
};

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'className') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('aria') || key === 'role' || key === 'for' || key === 'datetime') node.setAttribute(key.replace(/^aria([A-Z])/, (m, c) => `aria-${c.toLowerCase()}`), value);
    else node[key] = value;
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export function formatDate(iso) {
  return iso ? dateFmt.format(new Date(iso)) : '—';
}

/** "in 3 h", "overdue by 2 d" — relative to the browser clock (display only; the overdue flag comes from the server). */
export function relativeDeadline(iso, now = Date.now()) {
  const diff = Date.parse(iso) - now;
  const abs = Math.abs(diff);
  const h = abs / 3600000;
  const text = h < 1 ? `${Math.max(1, Math.round(abs / 60000))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`;
  return diff >= 0 ? `due in ${text}` : `${text} ago`;
}

export function priorityBadge(r) {
  return el('span', { className: `badge badge-${r.priority_level}`, text: `${LABELS.priority[r.priority_level]} · ${r.priority_score}` });
}
function statusBadge(status) {
  return el('span', { className: 'badge badge-status', text: LABELS.status[status] });
}
function overdueBadge() {
  return el('span', { className: 'badge badge-overdue', text: 'Overdue' });
}

// ---------- auth ----------
export function renderAuth(s) {
  const loggedIn = Boolean(s.user);
  $('login-view').hidden = loggedIn;
  $('app-view').hidden = !loggedIn;
  $('user-bar').hidden = !loggedIn;
  $('user-label').textContent = loggedIn ? `${s.user.display_name} (${LABELS.role[s.user.role]})` : '';
}

// ---------- flash ----------
export function renderFlash(s) {
  const box = $('flash');
  if (!s.flash) { box.hidden = true; box.textContent = ''; return; }
  box.hidden = false;
  box.className = `flash${s.flash.kind === 'error' ? ' flash-error' : ''}`;
  box.textContent = s.flash.message;
}

// ---------- summary ----------
export function renderSummary(s) {
  const sum = s.summary;
  $('stat-open').textContent = sum ? sum.open : '–';
  $('stat-critical').textContent = sum ? sum.critical : '–';
  $('stat-overdue').textContent = sum ? sum.overdue : '–';
  $('stat-total').textContent = sum ? sum.total : '–';
}

// ---------- board (J1) ----------
export function renderBoard(s) {
  $('board-loading').hidden = !(s.loading && s.requests.length === 0);
  $('board-error').hidden = !s.error;
  $('board-error').textContent = s.error || '';
  $('result-count').textContent = s.error ? '' : resultCountLabel(s);

  const empty = !s.loading && !s.error && s.requests.length === 0;
  $('board-empty').hidden = !empty;
  $('board-table').hidden = s.requests.length === 0;

  const rows = s.requests.map((r) => {
    const open = el('button', {
      type: 'button', className: 'row-link', text: `#${r.id}`,
      ariaLabel: `Open request ${r.id}: ${LABELS.asset_type[r.asset_type]} at ${r.location}`,
      dataset: { id: String(r.id) },
    });
    const deadline = el('td', { dataset: { label: 'Deadline' } }, [
      el('time', { datetime: r.deadline_at, text: relativeDeadline(r.deadline_at), title: formatDate(r.deadline_at) }),
    ]);
    if (r.overdue) deadline.append(' ', overdueBadge());
    const tr = el('tr', { dataset: { id: String(r.id) }, className: r.id === s.selectedId ? 'is-selected' : '' }, [
      el('td', { dataset: { label: 'Request' } }, open),
      el('td', { dataset: { label: 'Priority' } }, priorityBadge(r)),
      el('td', { className: 'cell-main', dataset: { label: 'Asset / location' } }, [
        el('strong', { text: LABELS.asset_type[r.asset_type] }), el('br'), document.createTextNode(r.location),
      ]),
      el('td', { dataset: { label: 'Crop' }, text: `${r.crop} (${LABELS.stage[r.growth_stage]})` }),
      el('td', { dataset: { label: 'Status' } }, statusBadge(r.status)),
      el('td', { dataset: { label: 'Assignee' }, text: r.assignee_name || 'Unassigned' }),
      deadline,
    ]);
    if (r.id === s.selectedId) tr.setAttribute('aria-current', 'true');
    return tr;
  });
  $('board-body').replaceChildren(...rows);
}

// ---------- detail + actions (J1 inspect, J3 update) ----------
let lastRenderedDetail;
export function renderDetail(s) {
  const panel = $('detail');
  panel.parentElement.classList.toggle('has-detail', Boolean(s.selected));
  if (!s.selected) { panel.hidden = true; lastRenderedDetail = null; return; }
  if (s.selected === lastRenderedDetail) return; // don't wipe a note the user is typing
  lastRenderedDetail = s.selected;
  const r = s.selected;
  panel.hidden = false;
  $('detail-title').textContent = `Request #${r.id}`;
  $('detail-badges').replaceChildren(priorityBadge(r), statusBadge(r.status), ...(r.overdue ? [overdueBadge()] : []));

  const fields = [
    ['Asset', LABELS.asset_type[r.asset_type]],
    ['Location', r.location],
    ['Crop', `${r.crop} — ${LABELS.stage[r.growth_stage]}`],
    ['Urgency', LABELS.urgency[r.urgency]],
    ['Priority', `${LABELS.priority[r.priority_level]} (score ${r.priority_score} of 9)`],
    ['Description', r.description],
    ['Reported by', r.requester_name],
    ['Reported', formatDate(r.created_at)],
    ['Fix by', `${formatDate(r.deadline_at)} (${relativeDeadline(r.deadline_at)})`],
    ['Technician', r.assignee_name || 'Unassigned'],
  ];
  if (r.resolution_note) fields.push(['Resolution', r.resolution_note]);
  $('detail-fields').replaceChildren(...fields.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));

  $('detail-timeline').replaceChildren(
    ...r.history.map((h) =>
      el('li', {}, [
        el('time', { datetime: h.changed_at, text: formatDate(h.changed_at) }),
        el('strong', { text: h.from_status ? `${LABELS.status[h.from_status]} → ${LABELS.status[h.to_status]}` : LABELS.status[h.to_status] }),
        document.createTextNode(` by ${h.changed_by_name}`),
        h.note ? el('div', { className: 'muted', text: h.note }) : null,
      ]),
    ),
  );

  $('action-error').hidden = true;
  $('detail-actions').replaceChildren(...availableActions(s).map((a) => actionControl(a, s)));
}

function actionControl(action, s) {
  const r = s.selected;
  switch (action) {
    case 'assign': {
      const select = el('select', { id: 'assign-tech', name: 'technician_id', required: true }, [
        el('option', { value: '', text: 'Choose technician…' }),
        ...s.technicians.map((t) => el('option', { value: String(t.id), text: t.display_name, selected: t.id === r.assignee_id })),
      ]);
      return el('form', { noValidate: true, dataset: { action: 'assign' } }, [
        el('label', { for: 'assign-tech', text: r.assignee_id ? 'Reassign technician' : 'Assign technician' }),
        select,
        el('button', { type: 'submit', className: 'btn btn-primary', text: r.assignee_id ? 'Reassign' : 'Assign' }),
      ]);
    }
    case 'start':
      return el('button', { type: 'button', className: 'btn btn-primary', dataset: { action: 'start' }, text: 'Start work (In progress)' });
    case 'resolve':
      return el('form', { noValidate: true, dataset: { action: 'resolve' } }, [
        el('label', { for: 'resolve-note', text: 'Resolution note (required, 5–500 characters)' }),
        el('textarea', { id: 'resolve-note', name: 'note', rows: 3, required: true, maxLength: 500 }),
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Mark resolved' }),
      ]);
    case 'close':
      return el('button', { type: 'button', className: 'btn btn-primary', dataset: { action: 'close' }, text: 'Close request' });
    case 'reopen':
      return el('button', { type: 'button', className: 'btn btn-ghost', dataset: { action: 'reopen' }, text: 'Reopen (back to technician)' });
    case 'withdraw':
      return el('button', { type: 'button', className: 'btn btn-danger', dataset: { action: 'withdraw' }, text: 'Withdraw request' });
    default:
      return null;
  }
}

// ---------- form errors ----------
export function showFieldErrors(form, details, prefix = 'r-') {
  form.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
  form.querySelectorAll('.field-error').forEach((n) => { n.textContent = ''; });
  let first = null;
  for (const d of details || []) {
    if (!d.field) continue;
    const msg = document.getElementById(`${prefix}${d.field}-err`);
    if (msg) msg.textContent = d.message;
    const input = form.elements[d.field];
    const target = input instanceof RadioNodeList ? input[0] : input;
    if (target) {
      if (input instanceof RadioNodeList) input.forEach((n) => n.setAttribute('aria-invalid', 'true'));
      else target.setAttribute('aria-invalid', 'true');
      first = first || target;
    }
  }
  if (first) first.focus();
}

export function renderAll(s) {
  renderAuth(s);
  renderFlash(s);
  if (!s.user) return;
  renderSummary(s);
  renderBoard(s);
  renderDetail(s);
}
