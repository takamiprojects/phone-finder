function pagination(query = {}) {
  const parsedPage = Number.parseInt(query.page, 10);
  const parsedSize = Number.parseInt(query.pageSize, 10);
  const pageSize = Number.isFinite(parsedSize) ? Math.min(100, Math.max(1, parsedSize)) : 20;
  const page = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1;
  return { page, pageSize, skip: (page - 1) * pageSize };
}

function searchRegex(value) {
  const text = String(value || '').trim().slice(0, 100);
  return text ? new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
}

function csvCell(value) {
  let text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

module.exports = { pagination, searchRegex, csvCell };
