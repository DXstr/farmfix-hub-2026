'use strict';
const express = require('express');
const { requireAuth, requireRole } = require('../auth');
const { computePriority } = require('../priority');
const { validateNewRequest, validateListQuery, parseId, STATUSES, LIMITS } = require('../validation');

/**
 * Status workflow (J3). Statuses only move forward; skipping a step is refused with 409.
 *   technician (assigned one only):  assigned -> in_progress -> resolved (resolution note required)
 *   manager:                         new/assigned -> assigned (via /assign), resolved -> closed,
 *                                    resolved/closed -> assigned  (= reopen)
 */
const TECHNICIAN_TRANSITIONS = { assigned: ['in_progress'], in_progress: ['resolved'] };
const MANAGER_TRANSITIONS = { resolved: ['closed', 'assigned'], closed: ['assigned'] };
const TECHNICIAN_TARGETS = ['in_progress', 'resolved'];
const MANAGER_TARGETS = ['closed', 'assigned'];

function canView(user, request) {
  if (user.role === 'manager') return true;
  if (user.role === 'requester') return request.requester_id === user.id;
  return request.assignee_id === user.id; // technician
}

function requestRoutes() {
  const router = express.Router();
  router.use(requireAuth);

  // Loads :id into req.request, or replies 404 / 403.
  function loadVisibleRequest(req, res, next) {
    const id = parseId(req.params.id);
    const request = id && req.app.locals.repo.getRequest(id, req.app.locals.now());
    if (!request) return res.status(404).json({ error: 'Request not found.' });
    if (!canView(req.user, request)) return res.status(403).json({ error: 'You are not allowed to view this request.' });
    req.request = request;
    return next();
  }

  // J1 — GET /api/requests?q=&status=&priority=&asset_type=&sort=   -> 200 [ ... ] | 400 | 401
  router.get('/', (req, res) => {
    const { errors, value } = validateListQuery(req.query);
    if (errors.length) return res.status(400).json({ error: 'Invalid filter.', details: errors });
    const { items, total } = req.app.locals.repo.listRequests(req.user, value, req.app.locals.now());
    res.setHeader('X-Total-Count', String(total)); // requests visible to this user before filtering
    return res.json(items);
  });

  // J1 — GET /api/requests/:id -> 200 {request, history} | 401 | 403 | 404
  router.get('/:id', loadVisibleRequest, (req, res) => {
    res.json({ ...req.request, history: req.app.locals.repo.getHistory(req.request.id) });
  });

  // J2 — POST /api/requests -> 201 | 400 | 401 | 409
  router.post('/', (req, res) => {
    const { repo, now } = req.app.locals;
    const { errors, value } = validateNewRequest(req.body);
    if (errors.length) return res.status(400).json({ error: 'Validation failed.', details: errors });

    const duplicate = repo.findOpenDuplicate(value.asset_type, value.location);
    if (duplicate) {
      return res.status(409).json({
        error: `An open request (#${duplicate.id}) already exists for this asset type in "${value.location}".`,
        duplicate_id: duplicate.id,
      });
    }
    const createdAt = now();
    const priority = computePriority(value, createdAt); // server-side business rule
    const id = repo.createRequest(
      {
        ...value,
        priority_score: priority.score,
        priority_level: priority.level,
        created_at: createdAt.toISOString(),
        deadline_at: priority.deadlineAt,
      },
      req.user.id,
    );
    const saved = repo.getRequest(id, now());
    return res.status(201).location(`/api/requests/${id}`).json({ ...saved, deadline_hours: priority.deadlineHours });
  });

  // J3 — PATCH /api/requests/:id/assign  {technician_id} -> 200 | 400 | 401 | 403 | 404 | 409
  router.patch('/:id/assign', requireRole('manager'), loadVisibleRequest, (req, res) => {
    const { repo, now } = req.app.locals;
    const techId = Number(req.body && req.body.technician_id);
    const technician = Number.isInteger(techId) && techId > 0 ? repo.findUserById(techId) : null;
    if (!technician || technician.role !== 'technician') {
      return res.status(400).json({ error: 'Validation failed.', details: [{ field: 'technician_id', message: 'Choose a valid technician.' }] });
    }
    if (!['new', 'assigned'].includes(req.request.status)) {
      return res.status(409).json({ error: `A request that is ${req.request.status} cannot be (re)assigned. Reopen it first.` });
    }
    repo.assignRequest(req.request.id, req.request.status, technician, req.user.id, now().toISOString());
    return res.json({ ...repo.getRequest(req.request.id, now()), history: repo.getHistory(req.request.id) });
  });

  // J3 — PATCH /api/requests/:id/status {status, note} -> 200 | 400 | 401 | 403 | 404 | 409
  router.patch('/:id/status', (req, res, next) => {
    const target = req.body && req.body.status;
    if (typeof target !== 'string' || !STATUSES.includes(target)) {
      return res.status(400).json({ error: 'Validation failed.', details: [{ field: 'status', message: `status must be one of: ${STATUSES.join(', ')}.` }] });
    }
    return next();
  }, loadVisibleRequest, (req, res) => {
    const { repo, now } = req.app.locals;
    const { user, request } = req;
    const target = req.body.status;
    const from = request.status;

    // 1. Permission (403): who may request this kind of change?
    let allowedMap;
    if (user.role === 'technician') {
      if (request.assignee_id !== user.id || !TECHNICIAN_TARGETS.includes(target)) {
        return res.status(403).json({ error: 'Only the assigned technician can progress this request.' });
      }
      allowedMap = TECHNICIAN_TRANSITIONS;
    } else if (user.role === 'manager') {
      if (!MANAGER_TARGETS.includes(target)) {
        return res.status(403).json({ error: 'Only the assigned technician can move a request to in progress or resolved.' });
      }
      allowedMap = MANAGER_TRANSITIONS;
    } else {
      return res.status(403).json({ error: 'Requesters cannot change the status of a request.' });
    }

    // 2. Workflow (409): is this transition legal from the current status?
    if (!(allowedMap[from] || []).includes(target)) {
      return res.status(409).json({ error: `Illegal status change: ${from} -> ${target}. Statuses move forward one step at a time.` });
    }

    // 3. Note rules (400)
    const rawNote = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    const [min, max] = LIMITS.resolutionNote;
    if (target === 'resolved' && (rawNote.length < min || rawNote.length > max)) {
      return res.status(400).json({ error: 'Validation failed.', details: [{ field: 'note', message: `A resolution note of ${min}-${max} characters is required to resolve a request.` }] });
    }
    if (rawNote.length > max) {
      return res.status(400).json({ error: 'Validation failed.', details: [{ field: 'note', message: `Note must be at most ${max} characters.` }] });
    }
    if (target === 'assigned' && !request.assignee_id) {
      return res.status(409).json({ error: 'This request has no technician to reopen it for. Assign one instead.' });
    }

    const nowIso = now().toISOString();
    const isReopen = target === 'assigned';
    repo.changeStatus({
      id: request.id,
      fromStatus: from,
      toStatus: target,
      userId: user.id,
      note: rawNote || (isReopen ? 'Reopened by manager' : null),
      resolutionNote: target === 'resolved' ? rawNote : isReopen ? null : request.resolution_note,
      resolvedAt: target === 'resolved' ? nowIso : isReopen ? null : request.resolved_at,
      nowIso,
    });
    return res.json({ ...repo.getRequest(request.id, now()), history: repo.getHistory(request.id) });
  });

  // DELETE /api/requests/:id -> 204 | 401 | 403 | 404 | 409  (requester withdraws own request while New)
  router.delete('/:id', loadVisibleRequest, (req, res) => {
    if (req.user.role !== 'requester' || req.request.requester_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the requester who reported it can withdraw a request.' });
    }
    if (req.request.status !== 'new') {
      return res.status(409).json({ error: 'Only a request that is still New can be withdrawn.' });
    }
    req.app.locals.repo.deleteRequest(req.request.id);
    return res.status(204).end();
  });

  return router;
}

function summaryRoutes() {
  const router = express.Router();
  // GET /api/summary -> 200 {total, open, critical, overdue, byStatus} | 401
  router.get('/', requireAuth, (req, res) => {
    res.json(req.app.locals.repo.summary(req.user, req.app.locals.now()));
  });
  return router;
}

module.exports = { requestRoutes, summaryRoutes, TECHNICIAN_TRANSITIONS, MANAGER_TRANSITIONS };
