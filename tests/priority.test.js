'use strict';
/** Business-rule tests for the Crop-Risk Priority Score (unit level, no HTTP). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { computePriority, levelForScore, isOverdue, URGENCY_POINTS, ASSET_POINTS, STAGE_POINTS } = require('../src/server/priority');

const T0 = new Date('2026-12-01T10:00:00.000Z');

test('pump failure at flowering with high urgency is Critical (score 9, 4 h deadline)', () => {
  const p = computePriority({ urgency: 'high', asset_type: 'irrigation_pump', growth_stage: 'flowering' }, T0);
  assert.equal(p.score, 9);
  assert.equal(p.level, 'critical');
  assert.equal(p.deadlineHours, 4);
  assert.equal(p.deadlineAt, '2026-12-01T14:00:00.000Z');
});

test('the same pump failure at seedling stage ranks lower than at flowering (the unique rule)', () => {
  const flowering = computePriority({ urgency: 'high', asset_type: 'irrigation_pump', growth_stage: 'flowering' }, T0);
  const seedling = computePriority({ urgency: 'high', asset_type: 'irrigation_pump', growth_stage: 'seedling' }, T0);
  assert.equal(seedling.score, 7);
  assert.equal(seedling.level, 'high');
  assert.ok(flowering.score > seedling.score);
});

test('level boundaries: 9/8 critical, 7/6 high, 5/4 normal, 3 low', () => {
  assert.deepEqual([9, 8, 7, 6, 5, 4, 3].map(levelForScore), ['critical', 'critical', 'high', 'high', 'normal', 'normal', 'low']);
});

test('deadlines per level: 4 h, 24 h, 72 h, 7 days', () => {
  const cases = [
    [{ urgency: 'high', asset_type: 'irrigation_pump', growth_stage: 'harvest' }, 'critical', 4],
    [{ urgency: 'medium', asset_type: 'valve', growth_stage: 'flowering' }, 'high', 24],
    [{ urgency: 'medium', asset_type: 'gateway', growth_stage: 'vegetative' }, 'normal', 72],
    [{ urgency: 'low', asset_type: 'other', growth_stage: 'seedling' }, 'low', 168],
  ];
  for (const [input, level, hours] of cases) {
    const p = computePriority(input, T0);
    assert.equal(p.level, level, JSON.stringify(input));
    assert.equal(Date.parse(p.deadlineAt) - T0.getTime(), hours * 3600 * 1000);
  }
});

test('exhaustive: every combination equals the sum of the three point tables and stays in 3..9', () => {
  let combos = 0;
  for (const u of Object.keys(URGENCY_POINTS)) {
    for (const a of Object.keys(ASSET_POINTS)) {
      for (const g of Object.keys(STAGE_POINTS)) {
        const p = computePriority({ urgency: u, asset_type: a, growth_stage: g }, T0);
        assert.equal(p.score, URGENCY_POINTS[u] + ASSET_POINTS[a] + STAGE_POINTS[g]);
        assert.ok(p.score >= 3 && p.score <= 9);
        assert.equal(p.level, levelForScore(p.score));
        combos += 1;
      }
    }
  }
  assert.equal(combos, 3 * 7 * 4);
});

test('point tables match the proposal', () => {
  assert.deepEqual(URGENCY_POINTS, { low: 1, medium: 2, high: 3 });
  assert.equal(ASSET_POINTS.irrigation_pump, 3);
  assert.equal(ASSET_POINTS.soil_sensor, 2);
  assert.equal(ASSET_POINTS.gateway, 2);
  assert.equal(ASSET_POINTS.machinery, 2);
  assert.equal(ASSET_POINTS.other, 1);
  assert.deepEqual(STAGE_POINTS, { seedling: 1, vegetative: 1, flowering: 3, harvest: 3 });
});

test('unvalidated values are refused instead of producing NaN', () => {
  assert.throws(() => computePriority({ urgency: 'urgent', asset_type: 'irrigation_pump', growth_stage: 'flowering' }, T0));
});

test('overdue: open request past its deadline is overdue; exactly at / before the deadline is not', () => {
  const r = { status: 'assigned', deadline_at: '2026-12-01T14:00:00.000Z' };
  assert.equal(isOverdue(r, new Date('2026-12-01T13:59:59.000Z')), false);
  assert.equal(isOverdue(r, new Date('2026-12-01T14:00:00.000Z')), false);
  assert.equal(isOverdue(r, new Date('2026-12-01T14:00:01.000Z')), true);
});

test('overdue: resolved and closed requests are never overdue', () => {
  const late = new Date('2027-01-01T00:00:00.000Z');
  assert.equal(isOverdue({ status: 'resolved', deadline_at: '2026-12-01T14:00:00.000Z' }, late), false);
  assert.equal(isOverdue({ status: 'closed', deadline_at: '2026-12-01T14:00:00.000Z' }, late), false);
});

test('overdue is time-zone independent (regression test for the "Overdue too early" diagnosis)', () => {
  // The deadline string carries "Z", so it is the same instant whatever the server/browser time zone is.
  const r = { status: 'new', deadline_at: '2026-12-01T14:00:00.000Z' };
  // 13:30 UTC is 15:30 in Cairo (UTC+2): not overdue yet, even though the local wall-clock is "past 14:00".
  assert.equal(isOverdue(r, new Date('2026-12-01T15:30:00+02:00')), false);
});
