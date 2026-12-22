# Lead Manager — Meru Technosoft Screening Assignment

A small, complete full-stack web app for tracking sales leads: add, list, search,
edit and delete leads, with a per-status dashboard. Built for the Meru Technosoft
Full Stack Developer screening assignment.

**[Practice workspace](https://ankushsingh21123-blip.github.io/meru-lead-manager/)** · Nine fictional leads. All edits reset on reload.
**Stack:** React (Vite) · Node.js + Express · SQLite (`node:sqlite`)

## Run it locally

```bash
# 1. Backend (API on http://localhost:3001)
cd backend
npm install
npm start

# 2. Frontend (http://localhost:5173) — in a second terminal
cd frontend
npm install
npm run dev
```

No database server to install: SQLite creates `backend/data/leads.db` on first
start. Copy `.env.example` to `.env` to change the port or database path.

Run the API tests:

```bash
cd backend
npm test        # 11 tests, node:test — no extra test framework
```

## What it does

| Feature | Where |
|---|---|
| Add a lead (name, email, phone, company, source dropdown, status) | Form at the top of the page |
| List all leads in a table, status shown as a coloured pill | Main table |
| Edit a lead, including its status | Edit button → same form, pre-filled |
| Delete a lead, with a confirmation dialog | Delete button → confirm modal |
| Search by name / email / company, filter by status | Toolbar above the table |
| Sort by newest, name, company or status; pagination (8 per page) | Toolbar + pager |
| Dashboard counts: total + per status | Cards at the top |
| Validation on frontend **and** backend (required name/email, valid email, valid phone, known source/status) | `frontend/src/App.jsx` + `backend/src/validate.js` |

## API

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/health` | Liveness check |
| GET | `/api/leads?search=&status=&sort=&order=&page=&limit=` | List, search, filter, sort, paginate |
| GET | `/api/leads/stats` | `{ total, New, Contacted, Qualified, Lost }` |
| POST | `/api/leads` | Create (201, or 400 with `{ errors }`) |
| GET | `/api/leads/:id` | One lead (404 if missing) |
| PUT | `/api/leads/:id` | Partial update (404 / 400) |
| DELETE | `/api/leads/:id` | Delete (204, or 404) |

## Tech choices (and why)

- **SQLite via Node's built-in `node:sqlite`** — zero setup (no server, no native
  addon to compile), a real relational database with a `CHECK` constraint on
  status and indexes on the two filtered/searched columns. For a screening
  app this is the right size; the schema would move to PostgreSQL unchanged.
- **Express** — the smallest honest backend for a REST API; one file of routes
  (`backend/src/server.js`), one file of validation, one file for the DB.
- **React + Vite** — the stack Meru uses; Vite's dev proxy means the frontend
  never hard-codes a backend URL, and in production Express serves the built
  frontend, so the whole app runs as a single service.
- **No auth** — deliberately scoped out (see below). Every other bonus item
  (sorting, pagination, dashboard counts, API tests) is in.

## Assumptions

- Phone and company are optional; name and email are required.
- Lead sources are a fixed list: Website, Referral, Social Media, Cold Call,
  Event, Other.
- One shared lead list (no per-user accounts) — see "With more time".
- Dates are stored as UTC `datetime('now')` strings and shown as dates only.

## What I would improve with more time

1. **Per-user auth** (signup/login with bcrypt + sessions) so each user sees
   only their own leads — the first bonus item, cut to keep the core solid.
2. **PostgreSQL** for a hosted deployment, since SQLite on a serverless host
   does not persist data between invocations (see Deployment).
3. **Edit history / audit log** for status changes, and CSV export of leads.

## Deployment

### GitHub Pages

The practice workspace uses the same React interface and an in-memory list instead
of the server. Use fictional details only. Try searching for **Plum Works**, changing
a lead's status, then selecting **Reset examples**. To check pagination, delete
the single entry on page two and confirm the remaining eight appear on page one.

From the repository root, run `npm ci --prefix frontend` then
`npm run build:demo --prefix frontend`. This regenerates the entire `docs/`
directory. Preview with `python -m http.server 8080 --bind 127.0.0.1 --directory docs`
and open http://127.0.0.1:8080/. Publish `main` → `/docs` on GitHub Pages.
The normal build keeps the Express API client.

### Full application

The repo ships with `vercel.json` + `api/index.js` so the app can run on
Vercel as one service (static frontend + Express as a serverless function).
Caveat: Vercel's filesystem is ephemeral, so demo data resets between
invocations — fine for a review click-through, not for real use. Locally,
data persists in `backend/data/leads.db`.

## Submission note

What I'm proud of: the app is small on purpose — one validation module shared
in spirit by frontend and backend, prepared statements everywhere, and tests
that spin up a real server against an in-memory database. The trickiest part
was keeping validation identical on both sides without duplicating the rules
in two languages: the frontend mirrors the backend's rules and messages
exactly, and the backend still re-checks everything.
