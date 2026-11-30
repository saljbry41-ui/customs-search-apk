
function normalizeDateString(rawDate) {
  const s = cleanStr(rawDate);
  if (!s) return "";
  if (/^\d+$/.test(s)) {
    const num = Number(s);
    const ms = s.length <= 10 ? num * 1000 : num;
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }
  return s.replace(/\//g, "-").slice(0, 10);
}

function extractYearFromRow(row) {
  const rawDate = row["تاريخ البيان"];
  const norm = normalizeDateString(rawDate);
  const match = norm.match(/^(\d{4})/);
  return match ? match[1] : "";
}

function matchesDescriptionCriteria(descValue, rawDescCriteria) {
  const descFilter = cleanStr(rawDescCriteria);
  if (!descFilter) return true;

  let termsStr = descFilter;
  let matchMode = "AND";
  let exclusionStr = "";

  if (descFilter.includes("|||")) {
    const parts = descFilter.split("|||");
    termsStr = parts[0] || "";
    matchMode = (parts[1] || "AND").toUpperCase();
    exclusionStr = parts[2] || "";
  }

  const normalizedRowDesc = normalizeArabicText(String(descValue ?? ""));
  const terms = termsStr
    .split(",")
    .map((t) => normalizeArabicText(t.trim()))
    .filter(Boolean);

  if (terms.length > 0) {
    if (matchMode === "OR") {
      const anyMatch = terms.some((term) => normalizedRowDesc.includes(term));
      if (!anyMatch) return false;
    } else {
      const allMatch = terms.every((term) => normalizedRowDesc.includes(term));
      if (!allMatch) return false;
    }
  }

  const exclusions = exclusionStr
    .split(",")
    .map((e) => normalizeArabicText(e.trim()))
    .filter(Boolean);

  if (exclusions.some((exc) => normalizedRowDesc.includes(exc))) {
    return false;
  }

  return true;
}

function matchesCriteria(row, criteria = {}) {
  if (!row || typeof row !== "object") return false;

  if (criteria.barcode) {
    const q = String(criteria.barcode).trim();
    const rowBarcode = String(row["الباركود"] ?? "").trim();
    if (/^\d{13}$/.test(q)) {
      if (rowBarcode !== q) return false;
    } else if (!rowBarcode.toLowerCase().includes(q.toLowerCase())) {
      return false;
    }
  }

  if (criteria.statement_no) {
    const q = String(criteria.statement_no).trim();
    const digitsOnly = q.replace(/\D+/g, "");
    const rowStmt = String(row["رقم البيان"] ?? "").trim();
    if (digitsOnly) {
      const allowed = new Set([digitsOnly, `C${digitsOnly}`, `c${digitsOnly}`]);
      if (!allowed.has(rowStmt)) return false;
    } else if (rowStmt !== q) {
      return false;
    }
  }

  if (criteria.brand) {
    const q = normalizeArabicText(String(criteria.brand));
    const rowBrand = normalizeArabicText(String(row["الماركة"] ?? ""));
    if (!rowBrand.includes(q)) return false;
  }

  if (criteria.tariff) {
    const q = String(criteria.tariff).trim();
    const rowTariff = String(row["البند التعريفي"] ?? "").trim();
    if (!rowTariff.startsWith(q)) return false;
  }

  if (criteria.statement_year) {
    const targetYear = String(criteria.statement_year).trim();
    if (extractYearFromRow(row) !== targetYear) return false;
  }

  if (!matchesDescriptionCriteria(row["وصف البضاعه"], criteria.description)) {
    return false;
  }

  const rowDate = normalizeDateString(row["تاريخ البيان"]);
  if (criteria.from_date) {
    const fromD = normalizeDateString(criteria.from_date);
    if (!rowDate || rowDate < fromD) return false;
  }
  if (criteria.to_date) {
    const toD = normalizeDateString(criteria.to_date);
    if (!rowDate || rowDate > toD) return false;
  }

  if (criteria.chapter) {
    const chapters = Array.isArray(criteria.chapter)
      ? criteria.chapter.map((c) => String(c).trim()).filter(Boolean)
      : String(criteria.chapter).split(",").map((c) => c.trim()).filter(Boolean);
    if (chapters.length > 0) {
      const rowTariff = String(row["البند التعريفي"] ?? "").trim();
      if (!chapters.some((ch) => rowTariff.startsWith(ch))) return false;
    }
  }

  if (criteria.rs_importer) {
    const rsList = Array.isArray(criteria.rs_importer)
      ? criteria.rs_importer.map((v) => String(v).trim()).filter(Boolean)
      : [String(criteria.rs_importer).trim()].filter(Boolean);
    if (rsList.length > 0) {
      const rowRs = cleanStr(
        row["ر.ض.للمستورد"] ??
        row["رقم ضريبة المستورد"] ??
        row["الرقم الضريبي"] ??
        row["ر.ض"] ??
        row["ر.ص"]
      );
      if (!rsList.includes(rowRs)) return false;
    }
  }

  if (criteria.importer) {
    const q = normalizeArabicText(String(criteria.importer));
    const rowImp = normalizeArabicText(String(row["المستورد"] ?? ""));
    if (!rowImp.includes(q)) return false;
  }

  if (criteria.appraiser) {
    const q = normalizeArabicText(String(criteria.appraiser));
    const rowApp = normalizeArabicText(String(row["المصفي"] ?? ""));
    if (!rowApp.includes(q)) return false;
  }

  if (criteria.origin) {
    const origins = Array.isArray(criteria.origin)
      ? criteria.origin.map((v) => String(v).trim().toUpperCase()).filter(Boolean)
      : [String(criteria.origin).trim().toUpperCase()].filter(Boolean);
    if (origins.length > 0) {
      const rowOrig = cleanStr(row["المنشأ"]).toUpperCase();
      if (!origins.includes(rowOrig)) return false;
    }
  }

  if (criteria.center) {
    const q = cleanStr(criteria.center);
    const rowCenter = cleanStr(row["المركز"]);
    if (rowCenter !== q) return false;
  }

  return true;
}

function filterAndPaginateRows(rows = [], criteria = {}, page = 1, pageSize = 50) {
  const filtered = rows.filter((r) => matchesCriteria(r, criteria));
  filtered.sort((a, b) => normalizeDateString(b["تاريخ البيان"]).localeCompare(normalizeDateString(a["تاريخ البيان"])));

  const totalRecords = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.max(1, Math.min(Number(page) || 1, totalPages));
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(startIdx, startIdx + pageSize);

  return {
    filteredRows: filtered,
    pageRows,
    total_records: totalRecords,
    total_pages: totalPages,
    current_page: safePage
  };
}

function getUniqueColumnValuesFromRows(rows = [], columnName, queryText = "", limit = 100) {
  const q = String(queryText || "").trim().toLowerCase();
  const unique = new Set();
  for (const r of rows) {
    const val = cleanStr(r?.[columnName]);
    if (!val) continue;
    if (!q || val.toLowerCase().includes(q)) {
      unique.add(val);
      if (unique.size >= limit) break;
    }
  }
  return [...unique].sort((a, b) => a.localeCompare(b, "ar"));
}

if (typeof window !== "undefined") {
  window.CustomsDB = {
    normalizeDateString,
    extractYearFromRow,
    matchesDescriptionCriteria,
    matchesCriteria,
    filterAndPaginateRows,
    getUniqueColumnValuesFromRows
  };
}
