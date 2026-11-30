
function normalizeImportedRow(rawRow = {}, rowIndex = 0) {
  const cleaned = {};
  for (const [key, val] of Object.entries(rawRow)) {
    const cleanKey = String(key ?? "").trim();
    if (!cleanKey) continue;
    if (val === null || val === undefined) {
      cleaned[cleanKey] = "";
    } else if (typeof val === "string") {
      cleaned[cleanKey] = val.trim();
    } else {
      cleaned[cleanKey] = val;
    }
  }

  if (cleaned.id === undefined || cleaned.id === null || String(cleaned.id).trim() === "") {
    cleaned.id = rowIndex + 1;
  }

  return processRowData(cleaned);
}

function parseRowsFromArrayBuffer(buffer, fileName = "") {
  const lower = String(fileName || "").toLowerCase();

  if (lower.endsWith(".json")) {
    const decoder = new TextDecoder("utf-8");
    const text = decoder.decode(buffer);
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.rows) ? parsed.rows : [];
    return arr.map((r, idx) => normalizeImportedRow(r, idx));
  }

  if (!window.XLSX) {
    throw new Error("مكتبة XLSX غير محمّلة لقراءة ملفات Excel/CSV");
  }

  const wb = window.XLSX.read(buffer, { type: "array" });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];

  const ws = wb.Sheets[firstSheetName];
  const rawRows = window.XLSX.utils.sheet_to_json(ws, { defval: "" });
  return rawRows.map((r, idx) => normalizeImportedRow(r, idx));
}

async function importRowsFromFile(file) {
  if (!file) {
    throw new Error("لم يتم اختيار ملف للاستيراد");
  }
  const buffer = await file.arrayBuffer();
  const rows = parseRowsFromArrayBuffer(buffer, file.name);
  const columnsSet = new Set();
  for (const r of rows) {
    Object.keys(r).forEach((k) => {
      if (cleanStr(k)) columnsSet.add(k);
    });
  }
  return {
    fileName: file.name,
    totalImported: rows.length,
    columns: [...columnsSet],
    rows
  };
}

if (typeof window !== "undefined") {
  window.CustomsImporter = {
    normalizeImportedRow,
    parseRowsFromArrayBuffer,
    importRowsFromFile
  };
}
