// -*- coding: utf-8 -*-
// نسخة مصححة ومحصّنة لتصدير Excel والمحوري والإحصائيات و PDF

const _FALLBACK_SAVE_DIR = "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث";
const _FALLBACK_EXPORT_COLS = [
  "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
  "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
  "العملة", "المنشأ", "عدد الوحدات السعرية",
  "الباركود", "ر.ص", "البند التعريفي",
  "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي"
];
const _FALLBACK_INVALID_SET = new Set(["", "-", "None", "none", "nan", "NaN", "NULL", "null"]);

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

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// === طبقة الحفظ الجذري بالدفعات عبر الجسر الأصلي مع مسارات بديلة ===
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

  // 1) الحفظ بالدفعات عبر الجسر الأصلي (أفضل للملفات الكبيرة)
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

  // 2) الحفظ المباشر عبر الجسر الأصلي
  if (bridge && typeof bridge.saveFile === "function") {
    const raw = bridge.saveFile(fullPath, b64, true);
    const res = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (res && res.ok) return fullPath;
    throw new Error((res && res.error) || "فشل حفظ الملف عبر الجسر");
  }

  // 3) الحفظ عبر Capacitor Filesystem كبديل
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

  // 4) التحميل عبر المتصفح كبديل أخير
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
  ws["!views"] = [{ rightToLeft: true }];
  ws["!cols"] = cols18.map(c => ({ wch: Math.max(String(c).length + 6, 14) }));
  XLSX.utils.book_append_sheet(wb, ws, "بيانات الجمارك");

  const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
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
    ws["!views"] = [{ rightToLeft: true }];
    ws["!cols"] = cols.map(c => ({ wch: Math.max(String(c).length + 6, 14) }));

    // دمج الخلايا المتشابهة عمودياً (محوري هرمي)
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

  const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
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
    ["ملخص وإحصائيات النتائج المطابقة"],
    [],
    ["المؤشر الإحصائي", "القيمة", "ملاحظات"],
    ["إجمالي السجلات المطابقة", statsData.total_records || 0, "كافة السجلات المطابقة للفلاتر"],
    ["عدد البيانات الجمركية الفريدة", statsData.unique_statements || 0, "حسب رقم البيان"],
    ["إجمالي الوزن الصافي", statsData.total_net_weight || 0, `من ${statsData.valid_weight_count || 0} سجل صالح`],
    ["متوسط سعر الطن", statsData.avg_ton_price || 0, `من ${statsData.valid_ton_count || 0} سجل سعري`],
    ["وسيط سعر الطن", statsData.median_ton_price || 0, "القيمة الوسطى لأسعار الطن"],
    ["أدنى سعر طن", statsData.min_ton_price || 0, "الحد الأدنى"],
    ["أعلى سعر طن", statsData.max_ton_price || 0, "الحد الأقصى"],
    [],
    ["العملة", "إجمالي القيمة بالأجنبي", "إجمالي الوزن الصافي", "عدد السجلات (النسبة %)"],
    ...(statsData.currency_breakdown || []).map(c => [
      c.currency, c.total_value, c.total_weight, `${c.count} (${c.pct}%)`
    ])
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(ws1Data);
  ws1["!views"] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, ws1, "الملخص الإحصائي");

  const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const ts = Math.floor(Date.now() / 1000);
  const baseName = String(fileName || `stats_summary_${ts}.xlsx`);
  const finalName = baseName.toLowerCase().endsWith(".xlsx") ? baseName : `${baseName}.xlsx`;
  const savedPath = await saveBase64ToAndroidStorage(arrayBufferToBase64(outBuf), targetDir || _getDefaultSaveDir(), finalName);
  return { success: true, message: `تم حفظ الملخص الإحصائي بنجاح في: ${savedPath}` };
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

  if (typeof PDFLib !== "undefined" && PDFLib && PDFLib.PDFDocument) {
    const { PDFDocument, StandardFonts, rgb, PageSizes } = PDFLib;
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    // صفحة أفقية A4
    const [pageW, pageH] = [PageSizes.A4[1], PageSizes.A4[0]];
    const margin = 20;
    const usableW = pageW - margin * 2;
    const colW = usableW / cols.length;
    const rowH = 18;
    const headerH = 22;

    const toSafePdfAscii = (txt) => {
      const str = String(txt ?? "-");
      return str.replace(/[^\x20-\x7E]/g, (ch) => {
        const code = ch.charCodeAt(0);
        if (code >= 0x0600 && code <= 0x06FF) return `[U+${code.toString(16).toUpperCase()}]`;
        return "?";
      });
    };

    let page = null;
    let y = 0;

    const startNewPage = () => {
      page = pdfDoc.addPage([pageW, pageH]);
      y = pageH - margin;
      page.drawRectangle({
        x: margin,
        y: y - headerH,
        width: usableW,
        height: headerH,
        color: rgb(0.125, 0.129, 0.141)
      });
      cols.forEach((col, i) => {
        const cellX = margin + i * colW;
        page.drawRectangle({
          x: cellX,
          y: y - headerH,
          width: colW,
          height: headerH,
          borderColor: rgb(0.81, 0.83, 0.86),
          borderWidth: 0.5
        });
        const label = toSafePdfAscii(col).slice(0, 22);
        page.drawText(label, {
          x: cellX + 3,
          y: y - headerH + 7,
          size: 7,
          font: fontBold,
          color: rgb(1, 1, 1)
        });
      });
      y -= headerH;
    };

    startNewPage();

    for (const r of rows) {
      if (y - rowH < margin) {
        startNewPage();
      }
      r.forEach((cellVal, i) => {
        const cellX = margin + i * colW;
        page.drawRectangle({
          x: cellX,
          y: y - rowH,
          width: colW,
          height: rowH,
          borderColor: rgb(0.81, 0.83, 0.86),
          borderWidth: 0.5
        });
        const txt = toSafePdfAscii(cellVal).slice(0, 24);
        page.drawText(txt, {
          x: cellX + 3,
          y: y - rowH + 6,
          size: 6.5,
          font,
          color: rgb(0.12, 0.16, 0.22)
        });
      });
      y -= rowH;
    }

    const pdfBytes = await pdfDoc.save();
    const savedPath = await saveBase64ToAndroidStorage(arrayBufferToBase64(pdfBytes), targetDir, finalName);
    return { success: true, message: `تم حفظ ملف PDF بنجاح في: ${savedPath}` };
  }

  const htmlTableRows = rows
    .map(r => `<tr>${r.map(cell => `<td>${_escapeHtmlSafe(cell)}</td>`).join("")}</tr>`)
    .join("");
  const printableHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: 'Cairo', Arial, sans-serif; direction: rtl; margin: 0; padding: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    th, td { border: 1px solid #D0D5DD; padding: 4px; text-align: center; word-break: break-word; }
    th { background: #202124; color: #fff; }
    tr:nth-child(even) { background: #F6F7F8; }
  </style></head><body><table><thead><tr>${cols.map(c => `<th>${_escapeHtmlSafe(c)}</th>`).join("")}</tr></thead><tbody>${htmlTableRows}</tbody></table></body></html>`;

  const htmlName = finalName.replace(/\.pdf$/i, ".html");
  const b64 = arrayBufferToBase64(new TextEncoder().encode(printableHtml).buffer);
  const savedPath = await saveBase64ToAndroidStorage(b64, targetDir, htmlName);
  return { success: true, message: `تم حفظ التقرير بنجاح في: ${savedPath}` };
}
