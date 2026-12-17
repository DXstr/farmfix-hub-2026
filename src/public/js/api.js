// api.js — the only module that talks to the server (HTTP layer).
// Every call returns parsed JSON or throws an ApiError carrying the HTTP status and server messages.

export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, body) {
  const options = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check that it is running.');
  }
  if (response.status === 204) return { data: null, headers: response.headers };
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new CustomEvent('ffh:unauthorized'));
    throw new ApiError(response.status, (data && data.error) || `Request failed (${response.status})`, (data && data.details) || []);
  }
  return { data, headers: response.headers };
}

/** Builds the J1 query string, leaving out "all"/empty filters. */
export function buildQuery(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== 'all' && value != null) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  login: (username, password) => request('POST', '/api/login', { username, password }).then((r) => r.data.user),
  logout: () => request('POST', '/api/logout'),
  me: () => request('GET', '/api/me').then((r) => r.data.user),
  listRequests: async (filters) => {
    const { data, headers } = await request('GET', `/api/requests${buildQuery(filters)}`);
    return { items: data, total: Number(headers.get('X-Total-Count') || data.length) };
  },
  getRequest: (id) => request('GET', `/api/requests/${id}`).then((r) => r.data),
  createRequest: (payload) => request('POST', '/api/requests', payload).then((r) => r.data),
  assign: (id, technicianId) => request('PATCH', `/api/requests/${id}/assign`, { technician_id: technicianId }).then((r) => r.data),
  changeStatus: (id, status, note) => request('PATCH', `/api/requests/${id}/status`, { status, note }).then((r) => r.data),
  withdraw: (id) => request('DELETE', `/api/requests/${id}`),
  summary: () => request('GET', '/api/summary').then((r) => r.data),
  technicians: () => request('GET', '/api/technicians').then((r) => r.data),
};
