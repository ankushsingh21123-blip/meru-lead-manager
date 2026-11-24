// Vercel serverless entry point: the same Express app as src/server.js,
// backed by a SQLite file in /tmp (Vercel's filesystem is ephemeral —
// demo data resets between invocations; see README > Deployment).
const { createApp } = require('../backend/src/server');
const { openDb } = require('../backend/src/db');

const db = openDb(process.env.DATABASE_PATH || '/tmp/leads.db');
module.exports = createApp(db);
