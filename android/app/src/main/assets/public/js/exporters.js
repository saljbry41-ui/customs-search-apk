// -*- coding: utf-8 -*-
// تصدير Excel والمحوري والإحصائيات و PDF بنفس تنسيق تقرير البايثون مع تشكيل العربية

const _FALLBACK_SAVE_DIR = "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث";
const _FALLBACK_EXPORT_COLS = [
  "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
  "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
  "العملة", "المنشأ", "عدد الوحدات السعرية",
  "الباركود", "ر.ص", "البند التعريفي",
  "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي"
];
const _FALLBACK_INVALID_SET = new Set(["", "-", "None", "none", "nan", "NaN", "NULL", "null"]);

const _PYTHON_PDF_WEIGHTS = {
  "وصف البضاعه": 2.6,
  "المستورد": 1.4,
  "المصفي": 1.2,
  "المركز": 1.0,
  "الماركة": 1.0,
  "البند التعريفي": 1.0,
  "القيمة بالاجنبي": 0.9,
  "تاريخ البيان": 0.9,
  "رقم البيان": 0.8,
  "سعر الطن": 0.8,
  "سعر الوحدة السعرية": 0.8,
  "سعر الطرد": 0.8,
  "المنشأ": 0.8,
  "العملة": 0.6,
  "عدد الوحدات السعرية": 0.7,
  "الباركود": 0.8,
  "ر.ص": 0.6,
  "عدد الطرد": 0.7,
  "الفئة": 0.6,
  "الوزن الصافي": 0.7
};

// جدول أشكال الحروف العربية [منفرد، بداية، وسط، نهاية، يتصل بما بعده]
const _AR_FORMS = {
  "\u0621": ["\uFE80", null, null, null, false],
  "\u0622": ["\uFE81", null, null, "\uFE82", false],
  "\u0623": ["\uFE83", null, null, "\uFE84", false],
  "\u0624": ["\uFE85", null, null, "\uFE86", false],
  "\u0625": ["\uFE87", null, null, "\uFE88", false],
  "\u0626": ["\uFE89", "\uFE8B", "\uFE8C", "\uFE8A", true],
  "\u0627": ["\uFE8D", null, null, "\uFE8E", false],
  "\u0628": ["\uFE8F", "\uFE91", "\uFE92", "\uFE90", true],
  "\u0629": ["\uFE93", null, null, "\uFE94", false],
  "\u062A": ["\uFE95", "\uFE97", "\uFE98", "\uFE96", true],
  "\u062B": ["\uFE99", "\uFE9B", "\uFE9C", "\uFE9A", true],
  "\u062C": ["\uFE9D", "\uFE9F", "\uFEA0", "\uFE9E", true],
  "\u062D": ["\uFEA1", "\uFEA3", "\uFEA4", "\uFEA2", true],
  "\u062E": ["\uFEA5", "\uFEA7", "\uFEA8", "\uFEA6", true],
  "\u062F": ["\uFEA9", null, null, "\uFEAA", false],
  "\u0630": ["\uFEAB", null, null, "\uFEAC", false],
  "\u0631": ["\uFEAD", null, null, "\uFEAE", false],
  "\u0632": ["\uFEAF", null, null, "\uFEB0", false],
  "\u0633": ["\uFEB1", "\uFEB3", "\uFEB4", "\uFEB2", true],
  "\u0634": ["\uFEB5", "\uFEB7", "\uFEB8", "\uFEB6", true],
  "\u0635": ["\uFEB9", "\uFEBB", "\uFEBC", "\uFEBA", true],
  "\u0636": ["\uFEBD", "\uFEBF", "\uFEC0", "\uFEBE", true],
  "\u0637": ["\uFEC1", "\uFEC3", "\uFEC4", "\uFEC2", true],
  "\u0638": ["\uFEC5", "\uFEC7", "\uFEC8", "\uFEC6", true],
  "\u0639": ["\uFEC9", "\uFECB", "\uFECC", "\uFECA", true],
  "\u063A": ["\uFECD", "\uFECF", "\uFED0", "\uFECE", true],
  "\u0641": ["\uFED1", "\uFED3", "\uFED4", "\uFED2", true],
  "\u0642": ["\uFED5", "\uFED7", "\uFED8", "\uFED6", true],
  "\u0643": ["\uFED9", "\uFEDB", "\uFEDC", "\uFEDA", true],
  "\u0644": ["\uFEDD", "\uFEDF", "\uFEE0", "\uFEDE", true],
  "\u0645": ["\uFEE1", "\uFEE3", "\uFEE4", "\uFEE2", true],
  "\u0646": ["\uFEE5", "\uFEE7", "\uFEE8", "\uFEE6", true],
  "\u0647": ["\uFEE9", "\uFEEB", "\uFEEC", "\uFEEA", true],
  "\u0648": ["\uFEED", null, null, "\uFEEE", false],
  "\u0649": ["\uFEEF", null, null, "\uFEF0", false],
  "\u064A": ["\uFEF1", "\uFEF3", "\uFEF4", "\uFEF2", true],
  "\u067E": ["\uFB56", "\uFB58", "\uFB59", "\uFB57", true],
  "\u0686": ["\uFB7A", "\uFB7C", "\uFB7D", "\uFB7B", true],
  "\u0698": ["\uFB8A", null, null, "\uFB8B", false],
  "\u06A9": ["\uFB8E", "\uFB90", "\uFB91", "\uFB8F", true],
  "\u06AF": ["\uFB92", "\uFB94", "\uFB95", "\uFB93", true],
  "\u06CC": ["\uFBFC", "\uFBFE", "\uFBFF", "\uFBFD", true]
};
const _LAM_LIGATURES = {
  "\u0622": ["\uFEF5", "\uFEF6"],
  "\u0623": ["\uFEF7", "\uFEF8"],
  "\u0625": ["\uFEF9", "\uFEFA"],
  "\u0627": ["\uFEFB", "\uFEFC"]
};
const _AR_DIACRITICS_RE = /[\u064B-\u065F\u0670]/;
const _AR_ANY_CHAR_RE = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function _reshapeArabicLine(line) {
  const s = String(line ?? "");
  if (!s || !_AR_ANY_CHAR_RE.test(s)) return s;

  const chars = Array.from(s);
  const shaped = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (_AR_DIACRITICS_RE.test(ch)) {
      i++;
      continue;
    }

    const prevInfo = i > 0 ? _AR_FORMS[chars[i - 1]] : null;
    const canConnectPrev = Boolean(prevInfo && prevInfo[4]);

    // دمج اللام مع الألف / الهمزة
    if (ch === "\u0644" && i + 1 < chars.length && _LAM_LIGATURES[chars[i + 1]]) {
      const lig = _LAM_LIGATURES[chars[i + 1]];
      shaped.push(canConnectPrev ? lig[1] : lig[0]);
      i += 2;
      continue;
    }

    const info = _AR_FORMS[ch];
    if (!info) {
      shaped.push(ch);
      i++;
      continue;
    }

    let nextIdx = i + 1;
    while (nextIdx < chars.length && _AR_DIACRITICS_RE.test(chars[nextIdx])) {
      nextIdx++;
    }
    const nextCh = nextIdx < chars.length ? chars[nextIdx] : null;
    const canConnectNext = Boolean(nextCh && _AR_FORMS[nextCh]);

    let glyph = info[0];
    if (canConnectPrev && canConnectNext && info[2]) glyph = info[2];
    else if (canConnectPrev && info[3]) glyph = info[3];
    else if (canConnectNext && info[1]) glyph = info[1];

    shaped.push(glyph);
    i++;
  }

  // عكس الترتيب البصري لـ RTL مع الحفاظ على تسلسل الأرقام الإنجليزية والرموز
  const visual = [];
  let numBuf = [];
  const flushNum = () => {
    if (numBuf.length) {
      visual.push(numBuf.join(""));
      numBuf = [];
    }
  };

  for (let idx = shaped.length - 1; idx >= 0; idx--) {
    const tok = shaped[idx];
    if (/^[0-9.,\-/]+$/.test(tok)) {
      numBuf.unshift(tok);
    } else {
      flushNum();
      visual.push(tok);
    }
  }
  flushNum();
  return visual.join("");
}

function _getDefaultSaveDir() {
  return (typeof DEFAULT_SAVE_DIR !== "undefined" && DEFAULT_SAVE_DIR) ? DEFAULT_SAVE_DIR : _FALLBACK_SAVE_DIR;
}

function _getExportCols18() {
  return (typeof EXPORT_COLUMNS_18 !== "undefined" && Array.isArray(EXPORT_COLUMNS_18) && EXPORT_COLUMNS_18.length)
    ? EXPORT_COLUMNS_18
    : _FALLBACK_EXPORT_COLS;
}

function _isInvalidCellVal(v) {
  if (v === null || v === undefined) return true;
  const s = String(v).trim();
  if (!s) return true;
  if (typeof INVALID_STR_SET !== "undefined" && INVALID_STR_SET && typeof INVALID_STR_SET.has === "function") {
    return INVALID_STR_SET.has(s);
  }
  return _FALLBACK_INVALID_SET.has(s);
}

function _cleanCellVal(v) {
  if (_isInvalidCellVal(v)) return "-";
  return String(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "").trim() || "-";
}

function _escapeHtmlSafe(str) {
  if (typeof escapeHtml === "function") return escapeHtml(str);
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function _sanitizeSheetName(name, existingNames) {
  let clean = String(name || "جدول").replace(/[\\/*?:\[\]]/g, "_").trim();
  if (!clean) clean = "جدول";
  clean = clean.slice(0, 28);
  let finalName = clean;
  let counter = 1;
  while (existingNames.includes(finalName)) {
    finalName = `${clean.slice(0, 25)}_${counter}`;
    counter++;
  }
  return finalName;
}

function _computeExcelColumnWidths(aoa, maxSampleRows = 250) {
  const colCount = aoa[0] ? aoa[0].length : 0;
  const cols = [];
  const limitR = Math.min(aoa.length, maxSampleRows + 1);
  for (let c = 0; c < colCount; c++) {
    let maxLen = String(aoa[0][c] ?? "").length;
    for (let r = 1; r < limitR; r++) {
      const vLen = String(aoa[r][c] ?? "").length;
      if (vLen > maxLen) maxLen = vLen;
    }
    cols.push({ wch: Math.min(Math.max(maxLen + 5, 12), 45) });
  }
  return cols;
}

function _styleExcelWorksheet(ws, aoa, options = {}) {
  const {
    headerFillRgb = "FF202124",
    headerFontColorRgb = "FFFFFFFF",
    evenFillRgb = "FFFFFFFF",
    oddFillRgb = "FFF6F7F8",
    borderColorRgb = "FFD0D5DD",
    fontName = "Amiri",
    headerSize = 11,
    bodySize = 10,
    headerRowIndex = 0,
    dataStartRowIndex = 1
  } = options;

  ws["!views"] = [{ rightToLeft: true }];
  ws["!cols"] = _computeExcelColumnWidths(aoa);

  const thinSide = { style: "thin", color: { rgb: borderColorRgb } };
  const cellBorder = { top: thinSide, bottom: thinSide, left: thinSide, right: thinSide };

  const headerStyle = {
    font: { name: fontName, sz: headerSize, bold: true, color: { rgb: headerFontColorRgb } },
    fill: { patternType: "solid", fgColor: { rgb: headerFillRgb } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: cellBorder
  };

  const evenStyle = {
    font: { name: fontName, sz: bodySize, bold: false, color: { rgb: "FF1F2937" } },
    fill: { patternType: "solid", fgColor: { rgb: evenFillRgb } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: cellBorder
  };

  const oddStyle = {
    font: { name: fontName, sz: bodySize, bold: false, color: { rgb: "FF1F2937" } },
    fill: { patternType: "solid", fgColor: { rgb: oddFillRgb } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: cellBorder
  };

  const rowsMeta = [];
  for (let r = 0; r < aoa.length; r++) {
    if (r === headerRowIndex) {
      rowsMeta.push({ hpt: 28 });
    } else if (r >= dataStartRowIndex) {
      rowsMeta.push({ hpt: 22 });
    } else {
      rowsMeta.push({ hpt: 20 });
    }
  }
  ws["!rows"] = rowsMeta;

  for (let r = 0; r < aoa.length; r++) {
    const rowArr = aoa[r] || [];
    for (let c = 0; c < rowArr.length; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!ws[addr]) continue;
      if (r === headerRowIndex) {
        ws[addr].s = headerStyle;
      } else if (r >= dataStartRowIndex) {
        ws[addr].s = ((r - dataStartRowIndex) % 2 === 0) ? evenStyle : oddStyle;
      }
    }
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function saveBase64ToAndroidStorage(base64Data, targetDir, fileName) {
  const defaultDir = _getDefaultSaveDir();
  const cleanDir = String(targetDir || defaultDir).replace(/\/+$/, "");
  const cleanName = String(fileName || ("report_" + Date.now() + ".xlsx")).replace(/^\/+/, "");
  const fullPath = cleanDir + "/" + cleanName;

  let b64 = String(base64Data || "");
  const commaIdx = b64.indexOf(",");
  if (commaIdx !== -1 && b64.slice(0, commaIdx).includes("base64")) {
    b64 = b64.slice(commaIdx + 1);
  }
  b64 = b64.replace(/\s+/g, "");

  const bridge = window.AndroidSqliteBridge;

  if (bridge && typeof bridge.openExportFile === "function") {
    const openRes = JSON.parse(bridge.openExportFile(fullPath));
    if (!openRes || !openRes.ok) {
      throw new Error("فشل فتح ملف الحفظ: " + ((openRes && openRes.error) || fullPath));
    }
    const CHUNK_SIZE = 240000;
    for (let i = 0; i < b64.length; i += CHUNK_SIZE) {
      const chunk = b64.slice(i, i + CHUNK_SIZE);
      const wRes = JSON.parse(bridge.writeExportChunk(chunk));
      if (!wRes || !wRes.ok) {
        try { bridge.closeExportFile(); } catch (_) {}
        throw new Error("فشل كتابة جزء من الملف: " + ((wRes && wRes.error) || ""));
      }
    }
    const closeRes = JSON.parse(bridge.closeExportFile());
    if (!closeRes || !closeRes.ok) {
      throw new Error("فشل إغلاق الملف: " + ((closeRes && closeRes.error) || ""));
    }
    return fullPath;
  }

  if (bridge && typeof bridge.saveFile === "function") {
    const raw = bridge.saveFile(fullPath, b64, true);
    const res = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (res && res.ok) return fullPath;
    throw new Error((res && res.error) || "فشل حفظ الملف عبر الجسر");
  }

  const cap = window.Capacitor;
  if (cap && cap.Plugins && cap.Plugins.Filesystem) {
    const { Filesystem, Directory } = cap.Plugins;
    const relDir = cleanDir.replace(/^\/storage\/emulated\/0\/?/, "");
    const fullRelPath = relDir ? `${relDir}/${cleanName}` : cleanName;
    await Filesystem.writeFile({
      path: fullRelPath,
      data: b64,
      directory: Directory.ExternalStorage,
      recursive: true
    });
    return `/storage/emulated/0/${fullRelPath}`;
  }

  const byteChars = atob(b64);
  const byteArr = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) byteArr[i] = byteChars.charCodeAt(i);
  const blob = new Blob([byteArr], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = cleanName;
  a.click();
  URL.revokeObjectURL(url);
  return cleanName;
}

async function exportStandardExcel(criteria, targetDir, fileName) {
  if (typeof XLSX === "undefined") {
    return { success: false, error: "مكتبة Excel (XLSX) غير محمّلة" };
  }
  const cols18 = _getExportCols18();
  const wb = XLSX.utils.book_new();
  const rowsAoA = [cols18];

  await window.dbEngine.iterateBatches(criteria, cols18, async (batchRows) => {
    for (const raw of batchRows) {
      const p = window.dbEngine.processRowData(raw);
      rowsAoA.push(cols18.map(col => _cleanCellVal(p[col])));
    }
  });

  if (rowsAoA.length <= 1) {
    return { success: false, error: "لا توجد نتائج لتصديرها" };
  }

  const ws = XLSX.utils.aoa_to_sheet(rowsAoA);
  _styleExcelWorksheet(ws, rowsAoA, {
    headerFillRgb: "FF202124",
    evenFillRgb: "FFFFFFFF",
    oddFillRgb: "FFF6F7F8",
    borderColorRgb: "FFD0D5DD",
    fontName: "Amiri",
    headerSize: 11,
    bodySize: 10,
    headerRowIndex: 0,
    dataStartRowIndex: 1
  });
  XLSX.utils.book_append_sheet(wb, ws, "بيانات الجمارك");

  const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array", cellStyles: true });
  const baseName = String(fileName || `customs_report_${Math.floor(Date.now() / 1000)}.xlsx`);
  const finalName = baseName.toLowerCase().endsWith(".xlsx") ? baseName : `${baseName}.xlsx`;
  const savedPath = await saveBase64ToAndroidStorage(arrayBufferToBase64(outBuf), targetDir, finalName);
  return { success: true, message: `تم حفظ ملف Excel بنجاح في: ${savedPath}` };
}

async function exportPivotExcel(criteria, pivotTables, targetDir, fileName) {
  if (typeof XLSX === "undefined") {
    return { success: false, error: "مكتبة Excel (XLSX) غير محمّلة" };
  }
  const tables = Array.isArray(pivotTables) ? pivotTables.filter(t => t && Array.isArray(t.columns) && t.columns.length > 0) : [];
  if (!tables.length) {
    return { success: false, error: "لم يتم تحديد أي جدول محوري صالح للتصدير." };
  }

  const wb = XLSX.utils.book_new();
  const allNeededCols = Array.from(new Set(tables.flatMap(t => t.columns)));
  const collectedRows = [];

  await window.dbEngine.iterateBatches(criteria, allNeededCols, async (batchRows) => {
    for (const raw of batchRows) {
      collectedRows.push(window.dbEngine.processRowData(raw));
    }
  });

  if (collectedRows.length === 0) {
    return { success: false, error: "لا توجد نتائج مطابقة لتصديرها." };
  }

  tables.forEach((tbl, idx) => {
    const cols = tbl.columns;
    const sorted = [...collectedRows].sort((a, b) => {
      const ka = cols.map(c => String(a[c] || "").trim().toLowerCase()).join("|");
      const kb = cols.map(c => String(b[c] || "").trim().toLowerCase()).join("|");
      return ka.localeCompare(kb);
    });

    const aoa = [cols];
    for (const r of sorted) {
      aoa.push(cols.map(c => _cleanCellVal(r[c])));
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    _styleExcelWorksheet(ws, aoa, {
      headerFillRgb: "FF202124",
      evenFillRgb: "FFFFFFFF",
      oddFillRgb: "FFF6F7F8",
      borderColorRgb: "FFD0D5DD",
      fontName: "Amiri",
      headerSize: 11,
      bodySize: 10,
      headerRowIndex: 0,
      dataStartRowIndex: 1
    });

    const merges = [];
    const totalRows = aoa.length;
    if (totalRows > 2) {
      for (let c = 0; c < cols.length; c++) {
        let r = 1;
        while (r < totalRows) {
          const valCurr = aoa[r][c];
          if (valCurr === "-" || !valCurr) {
            r++;
            continue;
          }
          let endR = r;
          while (endR + 1 < totalRows && aoa[endR + 1][c] === valCurr) {
            endR++;
          }
          if (endR > r) {
            merges.push({ s: { r: r, c: c }, e: { r: endR, c: c } });
          }
          r = endR + 1;
        }
      }
    }
    if (merges.length) ws["!merges"] = merges;

    const sheetTitle = _sanitizeSheetName(tbl.name || `جدول ${idx + 1}`, wb.SheetNames);
    XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
  });

  const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array", cellStyles: true });
  const baseName = String(fileName || `pivot_customs_report_${Math.floor(Date.now() / 1000)}.xlsx`);
  const finalName = baseName.toLowerCase().endsWith(".xlsx") ? baseName : `${baseName}.xlsx`;
  const savedPath = await saveBase64ToAndroidStorage(arrayBufferToBase64(outBuf), targetDir, finalName);
  return { success: true, message: `تم حفظ التقرير المحوري Excel بنجاح في: ${savedPath}` };
}

async function exportStatsExcel(statsData, targetDir, fileName) {
  if (typeof XLSX === "undefined") {
    return { success: false, error: "مكتبة Excel (XLSX) غير محمّلة" };
  }
  const wb = XLSX.utils.book_new();

  const ws1Data = [
    ["ملخص وإحصائيات النتائج المطابقة", "", "", ""],
    ["", "", "", ""],
    ["المؤشر الإحصائي", "القيمة", "ملاحظات", ""],
    ["إجمالي السجلات المطابقة", statsData.total_records || 0, "كافة السجلات المطابقة للفلاتر", ""],
    ["عدد البيانات الجمركية الفريدة", statsData.unique_statements || 0, "حسب رقم البيان", ""],
    ["إجمالي الوزن الصافي", statsData.total_net_weight || 0, `من ${statsData.valid_weight_count || 0} سجل صالح`, ""],
    ["متوسط سعر الطن", statsData.avg_ton_price || 0, `من ${statsData.valid_ton_count || 0} سجل سعري`, ""],
    ["وسيط سعر الطن", statsData.median_ton_price || 0, "القيمة الوسطى لأسعار الطن", ""],
    ["أدنى سعر طن", statsData.min_ton_price || 0, "الحد الأدنى", ""],
    ["أعلى سعر طن", statsData.max_ton_price || 0, "الحد الأقصى", ""],
    ["", "", "", ""],
    ["العملة", "إجمالي القيمة بالأجنبي", "إجمالي الوزن الصافي", "عدد السجلات (النسبة %)"],
    ...(statsData.currency_breakdown || []).map(c => [
      c.currency, c.total_value, c.total_weight, `${c.count} (${c.pct}%)`
    ])
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(ws1Data);
  _styleExcelWorksheet(ws1, ws1Data, {
    headerFillRgb: "FF202124",
    evenFillRgb: "FFFFFFFF",
    oddFillRgb: "FFF6F7F8",
    borderColorRgb: "FFD0D5DD",
    fontName: "Amiri",
    headerSize: 11,
    bodySize: 10,
    headerRowIndex: 2,
    dataStartRowIndex: 3
  });
  ws1["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];
  XLSX.utils.book_append_sheet(wb, ws1, "الملخص الإحصائي");

  const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array", cellStyles: true });
  const ts = Math.floor(Date.now() / 1000);
  const baseName = String(fileName || `stats_summary_${ts}.xlsx`);
  const finalName = baseName.toLowerCase().endsWith(".xlsx") ? baseName : `${baseName}.xlsx`;
  const savedPath = await saveBase64ToAndroidStorage(arrayBufferToBase64(outBuf), targetDir || _getDefaultSaveDir(), finalName);
  return { success: true, message: `تم حفظ الملخص الإحصائي بنجاح في: ${savedPath}` };
}

async function _loadArabicFontBytes() {
  const urls = [
    "./fonts/Amiri-Regular.ttf",
    "fonts/Amiri-Regular.ttf",
    "https://github.com/google/fonts/raw/main/ofl/amiri/Amiri-Regular.ttf"
  ];
  for (const u of urls) {
    try {
      const resp = await fetch(u);
      if (resp && resp.ok) {
        const buf = await resp.arrayBuffer();
        if (buf && buf.byteLength > 20000) return buf;
      }
    } catch (_) {}
  }
  return null;
}

async function exportPdfReport(criteria, targetDir, fileName, customColumns = null) {
  const cols = (customColumns && customColumns.length) ? customColumns : _getExportCols18();
  const rows = [];

  await window.dbEngine.iterateBatches(criteria, cols, async (batchRows) => {
    for (const raw of batchRows) {
      const p = window.dbEngine.processRowData(raw);
      rows.push(cols.map(c => _cleanCellVal(p[c])));
    }
  });

  if (rows.length === 0) {
    return { success: false, error: "لا توجد نتائج لتصديرها" };
  }

  const baseName = String(fileName || `customs_report_${Math.floor(Date.now() / 1000)}.pdf`);
  const finalName = baseName.toLowerCase().endsWith(".pdf") ? baseName : `${baseName}.pdf`;

  const pdfCols = cols.slice().reverse();
  const totalW = pdfCols.reduce((acc, c) => acc + (_PYTHON_PDF_WEIGHTS[c] || 1.0), 0);

  if (typeof PDFLib !== "undefined" && PDFLib && PDFLib.PDFDocument && typeof fontkit !== "undefined") {
    const fontBytes = await _loadArabicFontBytes();
    if (fontBytes) {
      const { PDFDocument, rgb, PageSizes } = PDFLib;
      const pdfDoc = await PDFDocument.create();
      pdfDoc.registerFontkit(fontkit);
      const arabicFont = await pdfDoc.embedFont(fontBytes, { subset: true });

      const [pageW, pageH] = [PageSizes.A4[1], PageSizes.A4[0]];
      const margin = 14.17;
      const usableW = pageW - margin * 2;
      const colWidths = pdfCols.map(c => ((_PYTHON_PDF_WEIGHTS[c] || 1.0) / totalW) * usableW);
      const headerH = 19;
      const baseRowH = 15;

      const wrapAndShape = (rawText, colWidthPt, fontSizePt) => {
        const cleaned = _cleanCellVal(rawText);
        const maxChars = Math.max(6, Math.floor((colWidthPt - 4) / (fontSizePt * 0.62)));
        const lines = [];
        for (let i = 0; i < cleaned.length; i += maxChars) {
          const part = cleaned.slice(i, i + maxChars);
          lines.push(_reshapeArabicLine(part));
        }
        return lines.length ? lines : [_reshapeArabicLine("-")];
      };

      let page = null;
      let y = 0;

      const drawHeader = () => {
        page = pdfDoc.addPage([pageW, pageH]);
        y = pageH - margin;
        let x = margin;
        for (let i = 0; i < pdfCols.length; i++) {
          const w = colWidths[i];
          page.drawRectangle({
            x,
            y: y - headerH,
            width: w,
            height: headerH,
            color: rgb(0.125, 0.129, 0.141),
            borderColor: rgb(0.816, 0.835, 0.867),
            borderWidth: 0.5
          });
          const hShaped = _reshapeArabicLine(pdfCols[i]);
          const textW = arabicFont.widthOfTextAtSize(hShaped, 7);
          page.drawText(hShaped, {
            x: x + Math.max(2, (w - textW) / 2),
            y: y - headerH + 6,
            size: 7,
            font: arabicFont,
            color: rgb(0.96, 0.96, 0.96)
          });
          x += w;
        }
        y -= headerH;
      };

      drawHeader();

      rows.forEach((origRow, rIdx) => {
        const reversedRow = origRow.slice().reverse();
        const cellLinesList = reversedRow.map((val, i) => wrapAndShape(val, colWidths[i], 6.5));
        const maxLines = Math.max(...cellLinesList.map(l => l.length), 1);
        const rowH = Math.max(baseRowH, maxLines * 8.5 + 4);

        if (y - rowH < margin) {
          drawHeader();
        }

        const bgColor = (rIdx % 2 === 1)
          ? rgb(0.965, 0.969, 0.973)
          : rgb(1, 1, 1);

        let x = margin;
        for (let i = 0; i < pdfCols.length; i++) {
          const w = colWidths[i];
          page.drawRectangle({
            x,
            y: y - rowH,
            width: w,
            height: rowH,
            color: bgColor,
            borderColor: rgb(0.816, 0.835, 0.867),
            borderWidth: 0.5
          });

          const lines = cellLinesList[i];
          lines.forEach((lineStr, lIdx) => {
            const lineW = arabicFont.widthOfTextAtSize(lineStr, 6.5);
            const lineY = y - 10 - lIdx * 8.2;
            if (lineY >= y - rowH + 2) {
              page.drawText(lineStr, {
                x: x + Math.max(2, (w - lineW) / 2),
                y: lineY,
                size: 6.5,
                font: arabicFont,
                color: rgb(0.122, 0.161, 0.216)
              });
            }
          });
          x += w;
        }
        y -= rowH;
      });

      const pdfBytes = await pdfDoc.save();
      const savedPath = await saveBase64ToAndroidStorage(arrayBufferToBase64(pdfBytes), targetDir, finalName);
      return { success: true, message: `تم إنشاء ملف PDF بنجاح في: ${savedPath}` };
    }
  }

  // بديل متوافق مع العربية بالكامل إذا لم يتوفر خط TTF
  const htmlTableRows = rows
    .map(r => `<tr>${r.map(cell => `<td>${_escapeHtmlSafe(cell)}</td>`).join("")}</tr>`)
    .join("");
  const printableHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>
    @page { size: A4 landscape; margin: 5mm; }
    body { font-family: 'Cairo', Arial, sans-serif; direction: rtl; margin: 0; padding: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 8px; }
    th, td { border: 1px solid #D0D5DD; padding: 3px; text-align: center; word-break: break-word; }
    th { background: #202124; color: #fff; }
    tr:nth-child(even) { background: #F6F7F8; }
  </style></head><body><table><thead><tr>${cols.map(c => `<th>${_escapeHtmlSafe(c)}</th>`).join("")}</tr></thead><tbody>${htmlTableRows}</tbody></table></body></html>`;

  const htmlName = finalName.replace(/\.pdf$/i, ".html");
  const b64 = arrayBufferToBase64(new TextEncoder().encode(printableHtml).buffer);
  const savedPath = await saveBase64ToAndroidStorage(b64, targetDir, htmlName);
  return { success: true, message: `تم حفظ التقرير بنجاح في: ${savedPath}` };
}
