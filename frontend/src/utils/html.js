const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ENTITIES[char]);

// For print windows that build raw HTML: escape every text field of a record.
export const escapeFields = (record) => Object.fromEntries(
  Object.entries(record || {}).map(([key, value]) => [key, typeof value === 'string' ? escapeHtml(value) : value])
);
