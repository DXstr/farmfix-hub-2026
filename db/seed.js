'use strict';
/**
 * Reproducible seed data. Timestamps are generated relative to "now" so the demo always contains a
 * realistic mix of fresh, due-soon and overdue requests. Priority values are produced by the same
 * computePriority() function the API uses, so seed data obeys the business rule.
 *
 * Demo accounts (all use the password in DEMO_PASSWORD — demo data only, not a real secret):
 *   manager        Mona Adel        (manager)
 *   tech.tarek     Tarek Hassan     (technician)
 *   tech.salma     Salma Fathy      (technician)
 *   worker.omar    Omar Khaled      (requester / farm worker)
 *   worker.nour    Nour Ibrahim     (requester / farm worker)
 */
const bcrypt = require('bcryptjs');
const { computePriority } = require('../src/server/priority');

const DEMO_PASSWORD = 'FarmFix2026!';

const USERS = [
  { username: 'manager', display_name: 'Mona Adel', role: 'manager' },
  { username: 'tech.tarek', display_name: 'Tarek Hassan', role: 'technician' },
  { username: 'tech.salma', display_name: 'Salma Fathy', role: 'technician' },
  { username: 'worker.omar', display_name: 'Omar Khaled', role: 'requester' },
  { username: 'worker.nour', display_name: 'Nour Ibrahim', role: 'requester' },
];

// hoursAgo = when it was reported. steps = status changes after creation: [status, hoursAfterCreation, note?]
const REQUESTS = [
  { by: 'worker.omar', location: 'North Field A', asset_type: 'irrigation_pump', crop: 'Tomato', growth_stage: 'flowering', urgency: 'high',
    description: 'Main irrigation pump stopped and makes a grinding noise. Tomato beds are drying out.', hoursAgo: 6,
    assign: 'tech.tarek', steps: [['assigned', 0.5], ['in_progress', 1]] },
  { by: 'worker.omar', location: 'Greenhouse 2', asset_type: 'soil_sensor', crop: 'Cucumber', growth_stage: 'flowering', urgency: 'high',
    description: 'Soil moisture sensor reports 0% even right after watering; readings look frozen.', hoursAgo: 2 },
  { by: 'worker.nour', location: 'Orchard East', asset_type: 'valve', crop: 'Mango', growth_stage: 'harvest', urgency: 'medium',
    description: 'Drip-line valve in row 14 is stuck half open and floods the path.', hoursAgo: 30,
    assign: 'tech.salma', steps: [['assigned', 2]] },
  { by: 'worker.nour', location: 'South Field C', asset_type: 'machinery', crop: 'Wheat', growth_stage: 'harvest', urgency: 'high',
    description: 'Combine harvester header belt snapped during harvest; machine cannot cut.', hoursAgo: 3,
    assign: 'tech.tarek', steps: [['assigned', 0.25]] },
  { by: 'worker.omar', location: 'Gateway Hut', asset_type: 'gateway', crop: 'Mixed', growth_stage: 'vegetative', urgency: 'medium',
    description: 'LoRa gateway goes offline every night around 2 am, sensors stop reporting.', hoursAgo: 50,
    assign: 'tech.salma', steps: [['assigned', 3], ['in_progress', 6], ['resolved', 20, 'Replaced the faulty PoE injector and updated gateway firmware.']] },
  { by: 'worker.nour', location: 'West Field B', asset_type: 'weather_sensor', crop: 'Maize', growth_stage: 'seedling', urgency: 'low',
    description: 'Rain gauge on the weather station is clogged with leaves and under-reports rain.', hoursAgo: 20 },
  { by: 'worker.omar', location: 'North Field A', asset_type: 'valve', crop: 'Tomato', growth_stage: 'vegetative', urgency: 'low',
    description: 'Small leak at the valve joint near the pump house, slowly dripping.', hoursAgo: 200 },
  { by: 'worker.nour', location: 'Greenhouse 1', asset_type: 'irrigation_pump', crop: 'Pepper', growth_stage: 'seedling', urgency: 'medium',
    description: 'Booster pump pressure is low in the morning, seedlings receive less water.', hoursAgo: 40,
    assign: 'tech.tarek', steps: [['assigned', 1], ['in_progress', 5]] },
  { by: 'worker.omar', location: 'Packing Shed', asset_type: 'machinery', crop: 'Potato', growth_stage: 'harvest', urgency: 'medium',
    description: 'Potato grader conveyor slips under load, the chain needs tension adjustment.', hoursAgo: 120,
    assign: 'tech.salma', steps: [['assigned', 4], ['in_progress', 10], ['resolved', 30, 'Re-tensioned chain and replaced two worn sprocket teeth.'], ['closed', 40, 'Verified by manager']] },
  { by: 'worker.nour', location: 'Orchard West', asset_type: 'other', crop: 'Citrus', growth_stage: 'vegetative', urgency: 'low',
    description: 'Bird-scare speaker in the orchard is silent; battery or timer may be faulty.', hoursAgo: 10 },
  { by: 'worker.omar', location: 'South Field C', asset_type: 'soil_sensor', crop: 'Wheat', growth_stage: 'vegetative', urgency: 'medium',
    description: 'Soil temperature probe cable chewed by rodents, sensor reads -40 C.', hoursAgo: 80,
    assign: 'tech.tarek', steps: [['assigned', 6]] },
  { by: 'worker.nour', location: 'Greenhouse 2', asset_type: 'gateway', crop: 'Cucumber', growth_stage: 'flowering', urgency: 'high',
    description: 'Greenhouse Wi-Fi gateway rebooting constantly, climate controller loses connection.', hoursAgo: 1 },
];

function seed(db, now = new Date()) {
  const insertUser = db.prepare('INSERT INTO users (username, display_name, role, password_hash) VALUES (?, ?, ?, ?)');
  const insertRequest = db.prepare(`
    INSERT INTO requests (location, asset_type, crop, growth_stage, urgency, description, priority_score, priority_level,
                          status, requester_id, assignee_id, resolution_note, created_at, updated_at, deadline_at, resolved_at)
    VALUES (@location, @asset_type, @crop, @growth_stage, @urgency, @description, @priority_score, @priority_level,
            @status, @requester_id, @assignee_id, @resolution_note, @created_at, @updated_at, @deadline_at, @resolved_at)`);
  const insertHistory = db.prepare(`
    INSERT INTO status_history (request_id, from_status, to_status, changed_by, note, changed_at) VALUES (?, ?, ?, ?, ?, ?)`);

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const ids = {};
  const at = (hoursAgo, plusHours = 0) => new Date(now.getTime() - (hoursAgo - plusHours) * 3600 * 1000);

  db.transaction(() => {
    db.exec('DELETE FROM sessions; DELETE FROM status_history; DELETE FROM requests; DELETE FROM users; DELETE FROM sqlite_sequence;');
    for (const u of USERS) ids[u.username] = Number(insertUser.run(u.username, u.display_name, u.role, passwordHash).lastInsertRowid);
    const managerId = ids.manager;

    for (const r of REQUESTS) {
      const created = at(r.hoursAgo);
      const p = computePriority(r, created);
      let status = 'new';
      let updated = created;
      let resolutionNote = null;
      let resolvedAt = null;
      const history = [[null, 'new', ids[r.by], 'Request reported', created]];
      for (const [to, after, note] of r.steps || []) {
        const when = at(r.hoursAgo, after);
        const actor = to === 'assigned' || to === 'closed' ? managerId : ids[r.assign];
        const histNote = to === 'assigned' ? `Assigned to ${USERS.find((u) => u.username === r.assign).display_name}` : note || null;
        history.push([status, to, actor, histNote, when]);
        if (to === 'resolved') { resolutionNote = note; resolvedAt = when.toISOString(); }
        status = to;
        updated = when;
      }
      const id = Number(insertRequest.run({
        location: r.location, asset_type: r.asset_type, crop: r.crop, growth_stage: r.growth_stage, urgency: r.urgency,
        description: r.description, priority_score: p.score, priority_level: p.level, status,
        requester_id: ids[r.by], assignee_id: r.assign ? ids[r.assign] : null, resolution_note: resolutionNote,
        created_at: created.toISOString(), updated_at: updated.toISOString(), deadline_at: p.deadlineAt, resolved_at: resolvedAt,
      }).lastInsertRowid);
      for (const [from, to, by, note, when] of history) insertHistory.run(id, from, to, by, note, when.toISOString());
    }
  })();
  return ids;
}

module.exports = { seed, DEMO_PASSWORD, USERS, REQUESTS };
