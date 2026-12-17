'use strict';
/** Entry point: `npm start`. Opens (or creates) the SQLite file and starts listening. */
const fs = require('fs');
const config = require('./config');
const { openDatabase } = require('./db');
const { createApp } = require('./app');

const isNew = !fs.existsSync(config.DB_PATH);
const db = openDatabase(config.DB_PATH);

const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
if (isNew || userCount === 0) {
  console.warn('Database has no users yet. Run `npm run db:reset` to load the seed data.');
}

const app = createApp({ db });
const server = app.listen(config.PORT, () => {
  console.log(`FarmFix Hub running at http://localhost:${config.PORT}`);
  console.log(`Database file: ${config.DB_PATH}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
