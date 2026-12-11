function escapeCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(columns, rows) {
  const headerLine = columns.map((col) => escapeCell(col.label ?? col.key)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCell(row[col.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
}

export function parseCsv(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { headers: [], rows: [] };
  }

  const normalized = text.replace(/^\uFEFF/, '');
  const records = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  const nonEmptyRecords = records.filter((row) =>
    row.some((cell) => cell.trim() !== '')
  );
  if (nonEmptyRecords.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = nonEmptyRecords[0].map((h) => h.trim().toLowerCase());
  const rows = nonEmptyRecords.slice(1).map((cells, idx) => {
    const obj = { __line: idx + 2 };
    headers.forEach((header, colIdx) => {
      if (header) {
        obj[header] = (cells[colIdx] ?? '').trim();
      }
    });
    return obj;
  });

  return { headers, rows };
}
