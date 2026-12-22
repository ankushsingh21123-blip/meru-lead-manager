// The Pages build keeps all edits in memory. Each tab starts with nine examples.
export function makeDemo() {
  const examples = [
    ['Nila', 'Juniper Press', 'Event', 'Contacted'],
    ['Ari', 'Plum Works', 'Referral', 'New'],
    ['Meera', 'Orchid House', 'Website', 'Qualified'],
    ['Sam', 'Pine Editions', 'Cold Call', 'Lost'],
    ['Tara', 'Plum Works', 'Referral', 'Contacted'],
    ['Leo', 'Moss Books', 'Social Media', 'New'],
    ['Dev', 'Elm Studio', 'Website', 'Qualified'],
    ['Ira', 'Moss Books', 'Event', 'New'],
    ['Mina', 'Juniper Press', 'Website', 'Contacted'],
  ];
  const rows = examples.map(([name, company, source, status], i) => ({
    id: i + 1, name, email: name.toLowerCase() + '@example.test', phone: '',
    company, source, status, created_at: '2025-11-0' + (i + 1),
  }));
  let nextId = rows.length + 1;
  const clean = input => Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, value.trim()]),
  );
  function index(id) {
    const i = rows.findIndex(row => row.id === id);
    if (i < 0) throw new Error('Lead not found.');
    return i;
  }

  return {
    async listLeads({ search, status, sort, order, page, limit }) {
      const term = search.trim().toLowerCase();
      const matches = rows.filter(row =>
        (!status || row.status === status) &&
        [row.name, row.email, row.company].some(value => value.toLowerCase().includes(term))
      );
      const direction = order === 'asc' ? 1 : -1;
      matches.sort((a, b) => direction * (a[sort].localeCompare(b[sort]) || a.id - b.id));
      const total = matches.length;
      const data = matches.slice((page - 1) * limit, page * limit);
      return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    },
    async getStats() {
      const counts = { total: rows.length, New: 0, Contacted: 0, Qualified: 0, Lost: 0 };
      for (const lead of rows) counts[lead.status]++;
      return counts;
    },
    async createLead(lead) {
      const row = { ...clean(lead), id: nextId++, created_at: new Date().toISOString() };
      rows.push(row);
      return row;
    },
    async updateLead(id, lead) {
      const i = index(id);
      rows[i] = { ...rows[i], ...clean(lead) };
      return rows[i];
    },
    async deleteLead(id) {
      rows.splice(index(id), 1);
    },
  };
}
