// Tiny API client — one function per endpoint, all errors surface as
// Error objects carrying the server's message (or field errors for 400s).
async function request(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(body?.error || 'Request failed.');
    err.status = res.status;
    err.fields = body?.errors || null;
    throw err;
  }
  return body;
}

export const api = {
  listLeads: (params) => {
    const q = new URLSearchParams(params).toString();
    return request(`/api/leads?${q}`);
  },
  getStats: () => request('/api/leads/stats'),
  createLead: (lead) =>
    request('/api/leads', { method: 'POST', body: JSON.stringify(lead) }),
  updateLead: (id, lead) =>
    request(`/api/leads/${id}`, { method: 'PUT', body: JSON.stringify(lead) }),
  deleteLead: (id) => request(`/api/leads/${id}`, { method: 'DELETE' }),
};
