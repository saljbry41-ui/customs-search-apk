const EXPORT_COLUMNS_18 = [
  "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
  "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
  "العملة", "المنشأ", "عدد الوحدات السعرية",
  "الباركود", "ر.ص", "البند التعريفي",
  "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي"
];

const INVALID_VALUES = new Set(["", "-", "None", "none", "nan", "NaN", "NULL", "null"]);

function cleanStr(val) {
  if (val === null || val === undefined) return "";
  const s = String(val).trim();
  return INVALID_VALUES.has(s) ? "" : s;
}

function normalizeArabicText(text, removeSpaces = false) {
  if (!text || typeof text !== "string") return "";
  let s = text
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F\u0670]/g, "");
  if (removeSpaces) {
    s = s.replace(/[-/\\:;|،؛]/g, "").replace(/\s+/g, "");
  } else {
    s = s.replace(/[-/\\:;|،؛]/g, " ").replace(/\s+/g, " ").trim();
  }
  return s.toLowerCase();
}

function parseNumber(rawVal) {
  if (rawVal === null || rawVal === undefined) return null;
  const s = String(rawVal).replace(/[,٬]/g, "").trim();
  if (!s || INVALID_VALUES.has(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function isEmptyOrZeroPackages(rawVal) {
  if (rawVal === null || rawVal === undefined) return true;
  const s = String(rawVal).replace(/[,٬]/g, "").trim();
  if (!s || INVALID_VALUES.has(s)) return true;
  const num = parseNumber(s);
  return num !== null && num === 0;
}

function processRowData(rowDict = {}) {
  const processed = { ...rowDict };

  const rawPkg = processed["عدد الطرد"];
  if (isEmptyOrZeroPackages(rawPkg)) {
    const fallbackPkg = processed[" الطرود"];
    if (fallbackPkg !== null && fallbackPkg !== undefined) {
      const fbStr = String(fallbackPkg).trim();
      if (!INVALID_VALUES.has(fbStr)) {
        processed["عدد الطرد"] = fallbackPkg;
      }
    }
  }

  const val = parseNumber(processed["القيمة بالاجنبي"]);
  const units = parseNumber(processed["عدد الوحدات السعرية"]);
  processed["سعر الوحدة السعرية"] =
    val !== null && units !== null && units !== 0
      ? (val / units).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "-";

  const packages = parseNumber(processed["عدد الطرد"]);
  processed["سعر الطرد"] =
    val !== null && packages !== null && packages !== 0
      ? (val / packages).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "-";

  return processed;
}

function computeStatisticsFromRows(rows = []) {
  const totalRecords = rows.length;
  const uniqueStatements = new Set();
  const tonPrices = [];
  let totalNetWeight = 0;
  let validWeightCount = 0;

  const currencyMap = new Map();
  const counters = {
    desc: new Map(),
    brand: new Map(),
    center: new Map(),
    origin: new Map(),
    importer: new Map()
  };

  const bump = (map, key) => {
    if (!key) return;
    map.set(key, (map.get(key) || 0) + 1);
  };

  for (const r of rows) {
    const stmtNo = cleanStr(r["رقم البيان"]);
    if (stmtNo) uniqueStatements.add(stmtNo);

    const tonVal = parseNumber(r["سعر الطن"]);
    if (tonVal !== null && tonVal > 0) tonPrices.push(tonVal);

    let weightVal = parseNumber(r["الوزن الصافي"]);
    if (weightVal !== null && weightVal > 0) {
      totalNetWeight += weightVal;
      validWeightCount += 1;
    } else {
      weightVal = 0;
    }

    let foreignVal = parseNumber(r["القيمة بالاجنبي"]);
    if (foreignVal === null || foreignVal < 0) foreignVal = 0;

    const currStr = cleanStr(r["العملة"]).toUpperCase() || "غير محدد";
    if (!currencyMap.has(currStr)) {
      currencyMap.set(currStr, { currency: currStr, count: 0, total_value: 0, total_weight: 0 });
    }
    const cEntry = currencyMap.get(currStr);
    cEntry.count += 1;
    cEntry.total_value += foreignVal;
    cEntry.total_weight += weightVal;

    bump(counters.desc, cleanStr(r["وصف البضاعه"]));
    bump(counters.brand, cleanStr(r["الماركة"]));
    bump(counters.center, cleanStr(r["المركز"]));
    const orig = cleanStr(r["المنشأ"]);
    if (orig) bump(counters.origin, orig.toUpperCase());
    bump(counters.importer, cleanStr(r["المستورد"]));
  }

  tonPrices.sort((a, b) => a - b);
  const avgTon = tonPrices.length
    ? Number((tonPrices.reduce((a, b) => a + b, 0) / tonPrices.length).toFixed(2))
    : 0;
  const mid = Math.floor(tonPrices.length / 2);
  const medianTon = tonPrices.length
    ? Number(
        (tonPrices.length % 2 !== 0
          ? tonPrices[mid]
          : (tonPrices[mid - 1] + tonPrices[mid]) / 2
        ).toFixed(2)
      )
    : 0;
  const minTon = tonPrices.length ? Number(tonPrices[0].toFixed(2)) : 0;
  const maxTon = tonPrices.length ? Number(tonPrices[tonPrices.length - 1].toFixed(2)) : 0;

  const topFromMap = (map, limit = 8) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([value, count]) => ({
        value,
        count,
        pct: totalRecords ? Number(((count / totalRecords) * 100).toFixed(1)) : 0
      }));

  const currencyBreakdown = [...currencyMap.values()]
    .sort((a, b) => b.total_value - a.total_value || b.count - a.count)
    .map((item) => ({
      ...item,
      pct: totalRecords ? Number(((item.count / totalRecords) * 100).toFixed(1)) : 0,
      total_value: Number(item.total_value.toFixed(2)),
      total_weight: Number(item.total_weight.toFixed(2))
    }));

  return {
    total_records: totalRecords,
    unique_statements: uniqueStatements.size,
    valid_ton_count: tonPrices.length,
    avg_ton_price: avgTon,
    median_ton_price: medianTon,
    min_ton_price: minTon,
    max_ton_price: maxTon,
    total_net_weight: Number(totalNetWeight.toFixed(2)),
    valid_weight_count: validWeightCount,
    currency_breakdown: currencyBreakdown,
    top_descriptions: topFromMap(counters.desc),
    top_brands: topFromMap(counters.brand),
    top_centers: topFromMap(counters.center),
    top_origins: topFromMap(counters.origin),
    top_importers: topFromMap(counters.importer)
  };
}

if (typeof window !== "undefined") {
  window.CustomsEngine = {
    EXPORT_COLUMNS_18,
    INVALID_VALUES,
    cleanStr,
    normalizeArabicText,
    parseNumber,
    isEmptyOrZeroPackages,
    processRowData,
    computeStatisticsFromRows
  };
}
