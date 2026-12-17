// state.js — the single, explicit application state object and the functions that change it.
// Flow: event (main.js) -> setState() here -> derived data (selectors below) -> render (render.js).

export const DEFAULT_FILTERS = Object.freeze({ q: '', status: 'open', priority: 'all', asset_type: 'all', sort: 'priority' });

export const state = {
  user: null,                 // {id, username, display_name, role} from the server session
  filters: { ...DEFAULT_FILTERS },
  requests: [],               // rows returned by GET /api/requests for the current filters
  totalVisible: 0,            // all requests this user may see (X-Total-Count), before filtering
  summary: null,              // GET /api/summary
  selectedId: null,           // id of the request open in the detail panel
  selected: null,             // GET /api/requests/:id (with history)
  technicians: [],            // manager only, for the assign drop-down
  loading: false,
  error: null,                // board-level error message
  flash: null,                // {message, kind} short confirmation / error banner
};

const listeners = new Set();

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setState(patch) {
  Object.assign(state, patch);
  for (const listener of listeners) listener(state);
}

export function setFilters(patch) {
  setState({ filters: { ...state.filters, ...patch } });
}

export function resetState() {
  setState({
    user: null, filters: { ...DEFAULT_FILTERS }, requests: [], totalVisible: 0, summary: null,
    selectedId: null, selected: null, technicians: [], loading: false, error: null, flash: null,
  });
}

// ---------- derived data (pure functions of state) ----------

export function resultCountLabel(s) {
  if (s.loading && s.requests.length === 0) return '';
  const n = s.requests.length;
  return `${n} of ${s.totalVisible} request${s.totalVisible === 1 ? '' : 's'}`;
}

export function overdueCount(s) {
  return s.requests.filter((r) => r.overdue).length;
}

/** Which J3 / delete actions the current user may see for the selected request. Mirrors the server rules. */
export function availableActions(s) {
  const r = s.selected;
  const u = s.user;
  if (!r || !u) return [];
  const actions = [];
  if (u.role === 'manager') {
    if (r.status === 'new' || r.status === 'assigned') actions.push('assign');
    if (r.status === 'resolved') actions.push('close');
    if ((r.status === 'resolved' || r.status === 'closed') && r.assignee_id) actions.push('reopen');
  }
  if (u.role === 'technician' && r.assignee_id === u.id) {
    if (r.status === 'assigned') actions.push('start');
    if (r.status === 'in_progress') actions.push('resolve');
  }
  if (u.role === 'requester' && r.requester_id === u.id && r.status === 'new') actions.push('withdraw');
  return actions;
}

// Exposed for debugging / evidence: inspect `window.farmfix.state` in DevTools.
window.farmfix = { state };
