'use strict';
/**
 * Crop-Risk Priority Score — the project's core business rule.
 *
 *   score = urgency points + asset criticality points + growth-stage points   (range 3..9)
 *
 *   urgency:        low 1, medium 2, high 3
 *   asset:          irrigation pump 3; soil sensor, weather sensor, gateway, machinery 2;
 *                   valve and other 1   (the proposal lists pump 3, sensor/gateway 2, machinery 2, other 1;
 *                   a valve is not named there, so it is scored as "other")
 *   growth stage:   seedling 1, vegetative 1, flowering 3, harvest 3
 *
 *   level / repair deadline:
 *     8-9  critical  4 hours
 *     6-7  high      24 hours
 *     4-5  normal    72 hours
 *     <=3  low       7 days
 *
 * The score is ALWAYS computed here on the server. Any priority sent by the browser is ignored.
 */

const URGENCY_POINTS = Object.freeze({ low: 1, medium: 2, high: 3 });

const ASSET_POINTS = Object.freeze({
  irrigation_pump: 3,
  soil_sensor: 2,
  weather_sensor: 2,
  gateway: 2,
  machinery: 2,
  valve: 1,
  other: 1,
});

const STAGE_POINTS = Object.freeze({ seedling: 1, vegetative: 1, flowering: 3, harvest: 3 });

const HOUR_MS = 60 * 60 * 1000;

const LEVEL_DEADLINE_HOURS = Object.freeze({ critical: 4, high: 24, normal: 72, low: 7 * 24 });

/** Statuses in which a request no longer counts as open work. */
const CLOSED_STATUSES = Object.freeze(['resolved', 'closed']);

function levelForScore(score) {
  if (score >= 8) return 'critical';
  if (score >= 6) return 'high';
  if (score >= 4) return 'normal';
  return 'low';
}

/**
 * @param {{urgency:string, asset_type:string, growth_stage:string}} input  already-validated values
 * @param {Date} createdAt
 * @returns {{score:number, level:string, deadlineHours:number, deadlineAt:string}}
 */
function computePriority({ urgency, asset_type, growth_stage }, createdAt) {
  const u = URGENCY_POINTS[urgency];
  const a = ASSET_POINTS[asset_type];
  const g = STAGE_POINTS[growth_stage];
  if (u === undefined || a === undefined || g === undefined) {
    throw new Error('computePriority called with an unvalidated value');
  }
  const score = u + a + g;
  const level = levelForScore(score);
  const deadlineHours = LEVEL_DEADLINE_HOURS[level];
  const deadlineAt = new Date(createdAt.getTime() + deadlineHours * HOUR_MS).toISOString();
  return { score, level, deadlineHours, deadlineAt };
}

/**
 * A request is overdue when it is still open and its deadline is in the past.
 * Both instants are parsed from ISO-8601 UTC strings, so the comparison is time-zone safe.
 */
function isOverdue(request, now = new Date()) {
  if (CLOSED_STATUSES.includes(request.status)) return false;
  return Date.parse(request.deadline_at) < now.getTime();
}

module.exports = {
  URGENCY_POINTS,
  ASSET_POINTS,
  STAGE_POINTS,
  LEVEL_DEADLINE_HOURS,
  CLOSED_STATUSES,
  levelForScore,
  computePriority,
  isOverdue,
};
