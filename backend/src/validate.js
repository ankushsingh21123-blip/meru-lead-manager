// Validation rules for a lead. The frontend mirrors these exact rules,
// so a user gets instant feedback — but the backend always re-checks,
// because frontend validation alone can be bypassed.
const SOURCES = ['Website', 'Referral', 'Social Media', 'Cold Call', 'Event', 'Other'];
const STATUSES = ['New', 'Contacted', 'Qualified', 'Lost'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+()\-.\s\d]{7,20}$/;

function str(v) {
  return typeof v === 'string' ? v.trim() : v;
}

// `partial` is true for PUT (update): only validate the fields that were sent.
function validateLead(input, { partial = false } = {}) {
  const errors = {};

  if (!partial || input.name !== undefined) {
    if (!str(input.name)) errors.name = 'Name is required.';
  }
  if (!partial || input.email !== undefined) {
    if (!str(input.email)) errors.email = 'Email is required.';
    else if (!EMAIL_RE.test(str(input.email))) errors.email = 'Enter a valid email address.';
  }
  if (input.phone !== undefined && str(input.phone) !== '' && !PHONE_RE.test(str(input.phone))) {
    errors.phone = 'Enter a valid phone number.';
  }
  if (input.source !== undefined && !SOURCES.includes(input.source)) {
    errors.source = 'Source must be one of: ' + SOURCES.join(', ') + '.';
  }
  if (input.status !== undefined && !STATUSES.includes(input.status)) {
    errors.status = 'Status must be one of: ' + STATUSES.join(', ') + '.';
  }
  return errors;
}

// Trim strings and drop unknown fields so only known columns reach the DB.
function cleanLead(input) {
  const out = {};
  for (const key of ['name', 'email', 'phone', 'company', 'source', 'status']) {
    if (input[key] !== undefined) out[key] = str(input[key]);
  }
  return out;
}

module.exports = { SOURCES, STATUSES, validateLead, cleanLead };
