import React, { useEffect, useState } from 'react';
import { api as remote } from './api';
import { makeDemo } from './demo';

const demo = import.meta.env.MODE === 'demo';
const api = demo ? makeDemo() : remote;

// Must match backend/src/validate.js — same rules, same messages.
const SOURCES = ['Website', 'Referral', 'Social Media', 'Cold Call', 'Event', 'Other'];
const STATUSES = ['New', 'Contacted', 'Qualified', 'Lost'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+()\-.\s\d]{7,20}$/;
const PAGE_SIZE = 8;

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  company: '',
  source: 'Website',
  status: 'New',
};

// Frontend validation — mirrors the backend so mistakes are caught
// before a request is sent. The backend still re-validates everything.
function validateForm(values) {
  const errors = {};
  if (!values.name.trim()) errors.name = 'Name is required.';
  if (!values.email.trim()) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  if (values.phone.trim() !== '' && !PHONE_RE.test(values.phone.trim())) {
    errors.phone = 'Enter a valid phone number.';
  }
  return errors;
}

function StatusPill({ status }) {
  return <span className={`pill pill-${status.toLowerCase()}`}>{status}</span>;
}

export default function App() {
  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ total: 0, New: 0, Contacted: 0, Qualified: 0, Lost: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('created_at');
  const [order, setOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [editingId, setEditingId] = useState(null); // null = adding, number = editing
  const [deleteTarget, setDeleteTarget] = useState(null); // lead awaiting delete confirm
  const [notice, setNotice] = useState(null); // { type: 'ok' | 'error', text }
  const [loading, setLoading] = useState(true);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    // A late response for an earlier filter must never replace newer results.
    let active = true;
    Promise.all([
      api.listLeads({ search, status: statusFilter, sort, order, page, limit: PAGE_SIZE }),
      api.getStats(),
    ]).then(([list, counts]) => {
      if (!active) return;
      const lastPage = Math.max(list.totalPages, 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setLeads(list.data);
      setTotal(list.total);
      setTotalPages(lastPage);
      setStats(counts);
    }).catch(err => {
      if (!active) return;
      setNotice({ type: 'error', text: 'Could not load leads — is the backend running? (' + err.message + ')' });
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [search, statusFilter, sort, order, page, revision]);

  function startEdit(lead) {
    setEditingId(lead.id);
    setForm({
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      company: lead.company,
      source: lead.source,
      status: lead.status,
    });
    setFormErrors({});
    setNotice(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
  }

  async function submitForm(event) {
    event.preventDefault();
    const errors = validateForm(form);
    if (Object.keys(errors).length) {
      setFormErrors(errors); // frontend validation failed — do not call the API
      return;
    }
    try {
      if (editingId === null) {
        await api.createLead(form);
        setNotice({ type: 'ok', text: 'Lead added.' });
        setPage(1); // new leads sort to the top, so jump back to page 1
      } else {
        await api.updateLead(editingId, form);
        setNotice({ type: 'ok', text: 'Lead updated.' });
      }
      cancelEdit();
      setRevision(n => n + 1);
    } catch (err) {
      // Backend validation errors come back per field; show them on the form.
      if (err.fields) setFormErrors(err.fields);
      else setNotice({ type: 'error', text: err.message });
    }
  }

  async function confirmDelete() {
    try {
      await api.deleteLead(deleteTarget.id);
      setNotice({ type: 'ok', text: `Deleted ${deleteTarget.name}.` });
      setDeleteTarget(null);
      if (editingId === deleteTarget.id) cancelEdit();
      setRevision(n => n + 1);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      setDeleteTarget(null);
    }
  }

  return (
    <main className="container">
      <header>
        <h1>Lead Manager</h1>
        {demo ? (
          <div className="demo">
            <span><strong>Practice workspace</strong> · Use fictional details only. Changes stay in this tab until you reload.</span>
            <button onClick={() => window.location.reload()}>Reset examples</button>
          </div>
        ) : <p>Track sales leads — add, search, update and delete them in one place.</p>}
      </header>

      {/* Dashboard counts per status (bonus feature) */}
      <section className="stats" aria-label="Lead counts">
        <div className="stat">
          <strong>{stats.total}</strong>
          <span>Total leads</span>
        </div>
        {STATUSES.map((s) => (
          <div className="stat" key={s}>
            <strong>{stats[s]}</strong>
            <span>{s}</span>
          </div>
        ))}
      </section>

      {notice && (
        <div className={`notice notice-${notice.type}`} role="status">
          {notice.text}
          <button onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {/* Add / edit form — same form, heading changes with the mode */}
      <section className="card">
        <h2>{editingId === null ? 'Add a lead' : `Edit lead #${editingId}`}</h2>
        <form onSubmit={submitForm} noValidate>
          <div className="grid">
            <label>
              Name *
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Priya Sharma"
              />
              {formErrors.name && <small className="error">{formErrors.name}</small>}
            </label>
            <label>
              Email *
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="priya@example.com"
              />
              {formErrors.email && <small className="error">{formErrors.email}</small>}
            </label>
            <label>
              Phone
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1 202 555 0100"
              />
              {formErrors.phone && <small className="error">{formErrors.phone}</small>}
            </label>
            <label>
              Company
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Acme Corp"
              />
            </label>
            <label>
              Source
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              >
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="actions">
            <button type="submit" className="primary">
              {editingId === null ? 'Add lead' : 'Save changes'}
            </button>
            {editingId !== null && (
              <button type="button" onClick={cancelEdit}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Search / filter / sort toolbar */}
      <section className="toolbar">
        <input
          type="search"
          aria-label="Search leads"
          placeholder="Search by name, email or company…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setOrder(e.target.value === 'created_at' ? 'desc' : 'asc');
            setPage(1);
          }}
          aria-label="Sort by"
        >
          <option value="created_at">Newest first</option>
          <option value="name">Name (A–Z)</option>
          <option value="company">Company (A–Z)</option>
          <option value="status">Status</option>
        </select>
        <button
          type="button"
          onClick={() => setOrder(order === 'asc' ? 'desc' : 'asc')}
          title="Toggle sort direction"
        >
          {order === 'asc' ? '↑ Asc' : '↓ Desc'}
        </button>
      </section>

      {/* Leads table */}
      <section className="card">
        {loading ? (
          <p>Loading leads…</p>
        ) : leads.length === 0 ? (
          <p className="empty">
            {search || statusFilter ? 'No matches. Try a different search or status.' : 'No leads yet — add your first one above.'}
          </p>
        ) : (
          <>
            <div className="results" role="region" aria-label="Lead results" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Company</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Added</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>{lead.name}</td>
                    <td>{lead.email}</td>
                    <td>{lead.phone || '—'}</td>
                    <td>{lead.company || '—'}</td>
                    <td>{lead.source}</td>
                    <td>
                      <StatusPill status={lead.status} />
                    </td>
                    <td>{lead.created_at.slice(0, 10)}</td>
                    <td className="row-actions">
                      <button type="button" onClick={() => startEdit(lead)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => setDeleteTarget(lead)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <div className="pagination">
              <span>
                {total} lead{total === 1 ? '' : 's'} · page {page} of {totalPages}
              </span>
              <span>
                <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  ← Prev
                </button>
                <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                  Next →
                </button>
              </span>
            </div>
          </>
        )}
      </section>

      {/* Delete confirmation — never delete on a single click */}
      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal">
            <h3>Delete this lead?</h3>
            <p>
              <strong>{deleteTarget.name}</strong> ({deleteTarget.email}) will be
              permanently removed. This cannot be undone.
            </p>
            <div className="actions">
              <button className="danger-solid" onClick={confirmDelete}>
                Yes, delete
              </button>
              <button onClick={() => setDeleteTarget(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
