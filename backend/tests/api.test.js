// API tests — run with `npm test` (node --test, no extra test framework).
// Each test file gets a fresh in-memory database and a server on a random
// port, so tests never touch the real leads.db file.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/server');
const { openDb } = require('../src/db');

let base;
let server;

test.before(async () => {
  const db = openDb(':memory:');
  const app = createApp(db);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

async function req(path, options = {}) {
  const res = await fetch(base + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const validLead = {
  name: 'Priya Sharma',
  email: 'priya@example.com',
  phone: '+91 98765 43210',
  company: 'Acme Corp',
  source: 'Website',
  status: 'New',
};

test('health check answers ok', async () => {
  const { status, body } = await req('/api/health');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
});

test('creates a lead and returns it with an id', async () => {
  const { status, body } = await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify(validLead),
  });
  assert.equal(status, 201);
  assert.equal(body.name, 'Priya Sharma');
  assert.equal(body.status, 'New');
  assert.ok(Number.isInteger(body.id));
});

test('rejects a lead with an invalid email', async () => {
  const { status, body } = await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ ...validLead, email: 'not-an-email' }),
  });
  assert.equal(status, 400);
  assert.ok(body.errors.email);
});

test('rejects a lead with a missing name', async () => {
  const { status, body } = await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ ...validLead, name: '   ' }),
  });
  assert.equal(status, 400);
  assert.ok(body.errors.name);
});

test('rejects a lead with an unknown status', async () => {
  const { status, body } = await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ ...validLead, status: 'Maybe' }),
  });
  assert.equal(status, 400);
  assert.ok(body.errors.status);
});

test('lists leads and filters by search and status', async () => {
  await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ ...validLead, name: 'Rahul Verma', email: 'rahul@example.com', status: 'Contacted' }),
  });
  const all = await req('/api/leads?limit=100');
  assert.ok(all.body.total >= 2);
  const byName = await req('/api/leads?search=rahul');
  assert.equal(byName.body.total, 1);
  assert.equal(byName.body.data[0].name, 'Rahul Verma');
  const byStatus = await req('/api/leads?status=Contacted');
  assert.ok(byStatus.body.data.every((l) => l.status === 'Contacted'));
});

test('stats count leads per status', async () => {
  const { body } = await req('/api/leads/stats');
  assert.equal(body.New, 1);
  assert.equal(body.Contacted, 1);
  assert.equal(body.total, 2);
});

test('updates a lead status and validates the update', async () => {
  const created = await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ ...validLead, name: 'Anita', email: 'anita@example.com' }),
  });
  const id = created.body.id;
  const updated = await req(`/api/leads/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ status: 'Qualified' }),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.status, 'Qualified');
  const bad = await req(`/api/leads/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ email: 'bad' }),
  });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.errors.email);
});

test('deletes a lead and then returns 404 for it', async () => {
  const created = await req('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ ...validLead, name: 'Temp', email: 'temp@example.com' }),
  });
  const gone = await req(`/api/leads/${created.body.id}`, { method: 'DELETE' });
  assert.equal(gone.status, 204);
  const again = await req(`/api/leads/${created.body.id}`);
  assert.equal(again.status, 404);
  const noSuch = await req('/api/leads/999999', { method: 'DELETE' });
  assert.equal(noSuch.status, 404);
});

test('pagination returns the right page', async () => {
  for (let i = 0; i < 10; i++) {
    await req('/api/leads', {
      method: 'POST',
      body: JSON.stringify({ ...validLead, name: `Lead ${i}`, email: `lead${i}@example.com` }),
    });
  }
  const page1 = await req('/api/leads?limit=8&page=1');
  const page2 = await req('/api/leads?limit=8&page=2');
  assert.equal(page1.body.data.length, 8);
  assert.ok(page2.body.data.length >= 1);
  assert.equal(page1.body.totalPages, Math.ceil(page1.body.total / 8));
  const ids1 = new Set(page1.body.data.map((l) => l.id));
  assert.ok(page2.body.data.every((l) => !ids1.has(l.id)));
});

test('equal sort values keep newest IDs first across pages', async () => {
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const body = { name: 'Tie fixture', email: `tie${i}@example.test` };
    const created = await req('/api/leads', { method: 'POST', body: JSON.stringify(body) });
    ids.push(created.body.id);
  }
  const filter = '/api/leads?search=Tie%20fixture&sort=name&order=desc&limit=2';
  const first = await req(filter + '&page=1');
  const next = await req(filter + '&page=2');
  assert.deepEqual([...first.body.data, ...next.body.data].map(row => row.id), ids.reverse());
});
