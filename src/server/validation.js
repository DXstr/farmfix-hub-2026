'use strict';
/**
 * Server-side validation. Browser validation (required/minlength attributes) is only a convenience;
 * every rule below is enforced here before any data is changed.
 */
const { URGENCY_POINTS, ASSET_POINTS, STAGE_POINTS } = require('./priority');

const ASSET_TYPES = Object.keys(ASSET_POINTS);
const URGENCIES = Object.keys(URGENCY_POINTS);
const GROWTH_STAGES = Object.keys(STAGE_POINTS);
const STATUSES = ['new', 'assigned', 'in_progress', 'resolved', 'closed'];
const PRIORITY_LEVELS = ['critical', 'high', 'normal', 'low'];
const SORTS = ['priority', 'deadline', 'newest'];

const LIMITS = Object.freeze({
  location: [2, 60],
  crop: [2, 40],
  description: [15, 500],
  resolutionNote: [5, 500],
  query: [0, 100],
});

function checkText(errors, body, field, [min, max], label) {
  const raw = body[field];
  if (raw === undefined || raw === null || raw === '') {
    errors.push({ field, message: `${label} is required.` });
    return undefined;
  }
  if (typeof raw !== 'string') {
    errors.push({ field, message: `${label} must be text.` });
    return undefined;
  }
  const value = raw.trim();
  if (value.length < min || value.length > max) {
    errors.push({ field, message: `${label} must be ${min}-${max} characters (after trimming spaces).` });
    return undefined;
  }
  return value;
}

function checkChoice(errors, body, field, allowed, label) {
  const raw = body[field];
  if (raw === undefined || raw === null || raw === '') {
    errors.push({ field, message: `${label} is required.` });
    return undefined;
  }
  if (typeof raw !== 'string' || !allowed.includes(raw)) {
    errors.push({ field, message: `${label} must be one of: ${allowed.join(', ')}.` });
    return undefined;
  }
  return raw;
}

/**
 * Validates the "Report a problem" form (J2).
 * Only whitelisted fields are copied into `value`; anything else (e.g. a tampered
 * priority_score, status or requester_id) is silently ignored.
 */
function validateNewRequest(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: [{ field: null, message: 'Request body must be a JSON object.' }] };
  }
  const value = {
    location: checkText(errors, body, 'location', LIMITS.location, 'Field / location'),
    asset_type: checkChoice(errors, body, 'asset_type', ASSET_TYPES, 'Asset type'),
    crop: checkText(errors, body, 'crop', LIMITS.crop, 'Crop'),
    growth_stage: checkChoice(errors, body, 'growth_stage', GROWTH_STAGES, 'Growth stage'),
    urgency: checkChoice(errors, body, 'urgency', URGENCIES, 'Urgency'),
    description: checkText(errors, body, 'description', LIMITS.description, 'Description'),
  };
  return { errors, value };
}

/** Validates GET /api/requests query parameters (J1). */
function validateListQuery(query) {
  const errors = [];
  const out = {};
  const one = (name) => (Array.isArray(query[name]) ? query[name][0] : query[name]);

  const q = one('q');
  if (q !== undefined && q !== '') {
    if (typeof q !== 'string' || q.length > LIMITS.query[1]) {
      errors.push({ field: 'q', message: 'Search text must be at most 100 characters.' });
    } else out.q = q.trim();
  }
  const status = one('status');
  if (status !== undefined && status !== '' && status !== 'all') {
    if (status === 'open' || STATUSES.includes(status)) out.status = status;
    else errors.push({ field: 'status', message: `status must be open, all or one of: ${STATUSES.join(', ')}.` });
  }
  const priority = one('priority');
  if (priority !== undefined && priority !== '' && priority !== 'all') {
    if (PRIORITY_LEVELS.includes(priority)) out.priority = priority;
    else errors.push({ field: 'priority', message: `priority must be one of: ${PRIORITY_LEVELS.join(', ')}.` });
  }
  const asset = one('asset_type');
  if (asset !== undefined && asset !== '' && asset !== 'all') {
    if (ASSET_TYPES.includes(asset)) out.asset_type = asset;
    else errors.push({ field: 'asset_type', message: `asset_type must be one of: ${ASSET_TYPES.join(', ')}.` });
  }
  const sort = one('sort');
  if (sort !== undefined && sort !== '') {
    if (SORTS.includes(sort)) out.sort = sort;
    else errors.push({ field: 'sort', message: `sort must be one of: ${SORTS.join(', ')}.` });
  }
  return { errors, value: out };
}

/** Parses a positive integer id from a route parameter; returns null when invalid. */
function parseId(raw) {
  if (typeof raw !== 'string' || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  return Number(raw);
}

module.exports = {
  ASSET_TYPES,
  URGENCIES,
  GROWTH_STAGES,
  STATUSES,
  PRIORITY_LEVELS,
  SORTS,
  LIMITS,
  validateNewRequest,
  validateListQuery,
  parseId,
};
