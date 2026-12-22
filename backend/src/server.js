// Lead Manager API — Express + SQLite (node:sqlite).
// REST endpoints:
//   GET    /api/health          — liveness check
//   GET    /api/leads           — list, ?search=&status=&sort=&order=&page=&limit=
//   GET    /api/leads/stats     — { total, New, Contacted, Qualified, Lost }
//   POST   /api/leads           — create (201, or 400 with { errors })
//   GET    /api/leads/:id       — one lead (404 if missing)
//   PUT    /api/leads/:id       — partial update (404 if missing)
//   DELETE /api/leads/:id       — delete (204, or 404 if missing)
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { openDb } = require('./db');
const { STATUSES, validateLead, cleanLead } = require('./validate');

const SORTABLE = ['name', 'email', 'company', 'status', 'created_at'];

function createApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  // Prepared statements: one per query shape, reused on every request.
  const listStmt = (where, orderBy) =>
    db.prepare(
      `SELECT * FROM leads ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    );
  const countStmt = (where) =>
    db.prepare(`SELECT COUNT(*) AS n FROM leads ${where}`);
  const getStmt = db.prepare('SELECT * FROM leads WHERE id = ?');
  const insertStmt = db.prepare(
    `INSERT INTO leads (name, email, phone, company, source, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const updateStmt = db.prepare(
    `UPDATE leads SET name = ?, email = ?, phone = ?, company = ?,
       source = ?, status = ?, updated_at = datetime('now') WHERE id = ?`,
  );
  const deleteStmt = db.prepare('DELETE FROM leads WHERE id = ?');
  const statsStmt = db.prepare(
    'SELECT status, COUNT(*) AS n FROM leads GROUP BY status',
  );

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // List leads: search matches name/email/company, status filters exactly.
  app.get('/api/leads', (req, res) => {
    const search = (req.query.search || '').trim();
    const status = (req.query.status || '').trim();
    const sort = SORTABLE.includes(req.query.sort) ? req.query.sort : 'created_at';
    const order = req.query.order === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 8, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const clauses = [];
    const params = [];
    if (search) {
      clauses.push('(name LIKE ? OR email LIKE ? OR company LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status) {
      if (!STATUSES.includes(status)) {
        return res.status(400).json({ errors: { status: 'Unknown status.' } });
      }
      clauses.push('status = ?');
      params.push(status);
    }
    const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
    const total = countStmt(where).get(...params).n;
    // Several leads can share a timestamp or status. Keep page boundaries stable.
    const rows = listStmt(where, `${sort} ${order}, id ${order}`).all(
      ...params,
      limit,
      (page - 1) * limit,
    );
    res.json({ data: rows, total, page, limit, totalPages: Math.ceil(total / limit) });
  });

  // Dashboard counts: one row per status, zeros filled in for empty statuses.
  app.get('/api/leads/stats', (req, res) => {
    const counts = { total: 0, New: 0, Contacted: 0, Qualified: 0, Lost: 0 };
    for (const row of statsStmt.all()) {
      counts[row.status] = row.n;
      counts.total += row.n;
    }
    res.json(counts);
  });

  app.post('/api/leads', (req, res) => {
    const body = cleanLead(req.body || {});
    const errors = validateLead(body);
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    const info = insertStmt.run(
      body.name,
      body.email,
      body.phone || '',
      body.company || '',
      body.source || 'Website',
      body.status || 'New',
    );
    res.status(201).json(getStmt.get(info.lastInsertRowid));
  });

  app.get('/api/leads/:id', (req, res) => {
    const lead = getStmt.get(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });
    res.json(lead);
  });

  app.put('/api/leads/:id', (req, res) => {
    const existing = getStmt.get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Lead not found.' });
    const body = cleanLead(req.body || {});
    const errors = validateLead(body, { partial: true });
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    const merged = { ...existing, ...body };
    updateStmt.run(
      merged.name,
      merged.email,
      merged.phone,
      merged.company,
      merged.source,
      merged.status,
      req.params.id,
    );
    res.json(getStmt.get(req.params.id));
  });

  app.delete('/api/leads/:id', (req, res) => {
    const info = deleteStmt.run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'Lead not found.' });
    res.status(204).end();
  });

  // In production the Express server also serves the built React frontend,
  // so the whole app runs as one service (one deploy, no CORS in prod).
  const distDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // JSON error handler: malformed JSON body -> 400, never a crash.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body is not valid JSON.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}

// Running `node src/server.js` starts the server; requiring this file (tests,
// serverless) only builds the app without listening.
if (require.main === module) {
  const db = openDb();
  const app = createApp(db);
  const port = process.env.PORT || 3001;
  app.listen(port, () => console.log(`Lead Manager API listening on http://localhost:${port}`));
}

module.exports = { createApp, openDb };
