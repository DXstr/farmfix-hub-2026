'use strict';
/**
 * Data-access layer. Every SQL statement uses bound parameters (? / @name) — user input is never
 * concatenated into SQL text, which prevents SQL injection.
 */
const { isOverdue } = require('./priority');

const SELECT_REQUEST = `
  SELECT r.*, req.display_name AS requester_name, a.display_name AS assignee_name
  FROM requests r
  JOIN users req ON req.id = r.requester_id
  LEFT JOIN users a ON a.id = r.assignee_id`;

/** Escapes LIKE wildcards so a search for "50%" matches the literal text. */
function likePattern(text) {
  return '%' + text.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

/** Role-based visibility: requesters see their own, technicians their assigned work, managers everything. */
function visibilityClause(user, params) {
  if (user.role === 'requester') {
    params.viewer = user.id;
    return 'r.requester_id = @viewer';
  }
  if (user.role === 'technician') {
    params.viewer = user.id;
    return 'r.assignee_id = @viewer';
  }
  return '1 = 1';
}

function withDerived(row, now) {
  if (!row) return row;
  return { ...row, overdue: isOverdue(row, now) };
}

function createRepository(db) {
  const stmt = {
    userByUsername: db.prepare('SELECT * FROM users WHERE username = ?'),
    userById: db.prepare('SELECT id, username, display_name, role FROM users WHERE id = ?'),
    technicians: db.prepare(`SELECT id, display_name FROM users WHERE role = 'technician' ORDER BY display_name`),
    requestById: db.prepare(`${SELECT_REQUEST} WHERE r.id = ?`),
    history: db.prepare(`
      SELECT h.id, h.from_status, h.to_status, h.note, h.changed_at, u.display_name AS changed_by_name
      FROM status_history h JOIN users u ON u.id = h.changed_by
      WHERE h.request_id = ? ORDER BY h.changed_at, h.id`),
    duplicateOpen: db.prepare(`
      SELECT id FROM requests
      WHERE asset_type = ? AND lower(location) = lower(?) AND status NOT IN ('resolved','closed')
      LIMIT 1`),
    insertRequest: db.prepare(`
      INSERT INTO requests (location, asset_type, crop, growth_stage, urgency, description,
                            priority_score, priority_level, status, requester_id,
                            created_at, updated_at, deadline_at)
      VALUES (@location, @asset_type, @crop, @growth_stage, @urgency, @description,
              @priority_score, @priority_level, 'new', @requester_id,
              @created_at, @created_at, @deadline_at)`),
    insertHistory: db.prepare(`
      INSERT INTO status_history (request_id, from_status, to_status, changed_by, note, changed_at)
      VALUES (?, ?, ?, ?, ?, ?)`),
    assign: db.prepare(`UPDATE requests SET assignee_id = ?, status = 'assigned', updated_at = ? WHERE id = ?`),
    setStatus: db.prepare(`
      UPDATE requests SET status = @status, updated_at = @now,
             resolution_note = @resolution_note, resolved_at = @resolved_at
      WHERE id = @id`),
    deleteRequest: db.prepare('DELETE FROM requests WHERE id = ?'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    sessionUser: db.prepare(`
      SELECT u.id, u.username, u.display_name, u.role, s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    deleteExpiredSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
  };

  return {
    findUserByUsername: (username) => stmt.userByUsername.get(username),
    findUserById: (id) => stmt.userById.get(id),
    listTechnicians: () => stmt.technicians.all(),

    createSession: (tokenHash, userId, expiresAt) => stmt.insertSession.run(tokenHash, userId, expiresAt),
    findSessionUser: (tokenHash) => stmt.sessionUser.get(tokenHash),
    deleteSession: (tokenHash) => stmt.deleteSession.run(tokenHash),
    deleteExpiredSessions: (nowIso) => stmt.deleteExpiredSessions.run(nowIso),

    /** J1: search / filter / sort the requests visible to `user`. Returns { items, total }. */
    listRequests(user, filters, now) {
      const params = {};
      const visibility = visibilityClause(user, params);
      const where = [visibility];
      if (filters.q) {
        params.q = likePattern(filters.q);
        where.push(`(r.description LIKE @q ESCAPE '\\' OR r.location LIKE @q ESCAPE '\\' OR r.crop LIKE @q ESCAPE '\\' OR r.asset_type LIKE @q ESCAPE '\\' OR CAST(r.id AS TEXT) = @qid)`);
        params.qid = filters.q.replace(/^#/, '');
      }
      if (filters.status === 'open') where.push(`r.status NOT IN ('resolved','closed')`);
      else if (filters.status) { params.status = filters.status; where.push('r.status = @status'); }
      if (filters.priority) { params.priority = filters.priority; where.push('r.priority_level = @priority'); }
      if (filters.asset_type) { params.asset_type = filters.asset_type; where.push('r.asset_type = @asset_type'); }

      const order = {
        priority: `r.priority_score DESC, r.deadline_at ASC, r.id DESC`,
        deadline: `r.deadline_at ASC, r.priority_score DESC`,
        newest: `r.created_at DESC, r.id DESC`,
      }[filters.sort || 'priority'];

      const rows = db.prepare(`${SELECT_REQUEST} WHERE ${where.join(' AND ')} ORDER BY ${order}`).all(params);
      const totalParams = {};
      const total = db
        .prepare(`SELECT COUNT(*) AS n FROM requests r WHERE ${visibilityClause(user, totalParams)}`)
        .get(totalParams).n;
      return { items: rows.map((r) => withDerived(r, now)), total };
    },

    getRequest(id, now) {
      return withDerived(stmt.requestById.get(id), now);
    },

    getHistory: (id) => stmt.history.all(id),

    findOpenDuplicate: (assetType, location) => stmt.duplicateOpen.get(assetType, location),

    /** J2: insert the request and its first history row in one transaction. */
    createRequest: db.transaction((data, userId) => {
      const info = stmt.insertRequest.run({ ...data, requester_id: userId });
      const id = Number(info.lastInsertRowid);
      stmt.insertHistory.run(id, null, 'new', userId, 'Request reported', data.created_at);
      return id;
    }),

    /** J3: manager assigns a technician. */
    assignRequest: db.transaction((id, fromStatus, technician, managerId, nowIso) => {
      stmt.assign.run(technician.id, nowIso, id);
      stmt.insertHistory.run(id, fromStatus, 'assigned', managerId, `Assigned to ${technician.display_name}`, nowIso);
    }),

    /** J3: technician progresses / resolves, manager closes / reopens. */
    changeStatus: db.transaction(({ id, fromStatus, toStatus, userId, note, resolutionNote, resolvedAt, nowIso }) => {
      stmt.setStatus.run({ id, status: toStatus, now: nowIso, resolution_note: resolutionNote, resolved_at: resolvedAt });
      stmt.insertHistory.run(id, fromStatus, toStatus, userId, note || null, nowIso);
    }),

    deleteRequest: (id) => stmt.deleteRequest.run(id),

    /** Summary panel numbers, derived from stored data for the requests visible to `user`. */
    summary(user, now) {
      const params = {};
      const visibility = visibilityClause(user, params);
      const rows = db
        .prepare(`SELECT r.status, r.priority_level, r.deadline_at FROM requests r WHERE ${visibility}`)
        .all(params);
      const result = { total: rows.length, open: 0, critical: 0, overdue: 0, byStatus: {} };
      for (const r of rows) {
        result.byStatus[r.status] = (result.byStatus[r.status] || 0) + 1;
        if (r.status === 'resolved' || r.status === 'closed') continue;
        result.open += 1;
        if (r.priority_level === 'critical') result.critical += 1;
        if (isOverdue(r, now)) result.overdue += 1;
      }
      return result;
    },
  };
}

module.exports = { createRepository, likePattern };
