'use strict';
/** `npm run db:reset` — (re)creates the database file from db/schema.sql and loads db/seed.js. */
const config = require('../src/server/config');
const { openDatabase } = require('../src/server/db');
const { seed, DEMO_PASSWORD, USERS } = require('../db/seed');

const db = openDatabase(config.DB_PATH);
seed(db);
const counts = db.prepare('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM requests) AS requests, (SELECT COUNT(*) FROM status_history) AS history').get();
db.close();

console.log(`Database reset: ${config.DB_PATH}`);
console.log(`Loaded ${counts.users} users, ${counts.requests} requests, ${counts.history} history rows.`);
console.log(`Demo accounts (password "${DEMO_PASSWORD}"): ${USERS.map((u) => `${u.username} [${u.role}]`).join(', ')}`);
