
function normalizeExportRows(rows = [], columns = EXPORT_COLUMNS_18) {
  return rows.map((rawRow) => {
    const processed = processRowData(rawRow);
    const out = {};
    for (const col of columns) {
      const val = processed[col];
      if (val === null || val === undefined) {
        out[col] = "-";
      } else {
        const s = String(val).trim();
        out[col] = !s || ["none", "null"].includes(s.toLowerCase()) ? "-" : s;
      }
    }
    return out;
  });
}

function buildExcelWorkbookFromRows(rows = [], columns = EXPORT_COLUMNS_18, sheetName = "بيانات الجمارك") {
  if (!window.XLSX) {
    throw new Error("مكتبة XLSX غير محمّلة");
  }
  const normalized = normalizeExportRows(rows, columns);
  const ws = window.XLSX.utils.json_to_sheet(normalized, { header: columns });
  ws["!cols"] = columns.map((col) => {
    let maxLen = String(col).length;
    for (let i = 0; i < Math.min(normalized.length, 250); i += 1) {
      const cellLen = String(normalized[i][col] ?? "").length;
      if (cellLen > maxLen) maxLen = cellLen;
    }
    return { wch: Math.min(Math.max(maxLen + 5, 12), 45) };
  });

  const wb = window.XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  window.XLSX.utils.book_append_sheet(wb, ws, String(sheetName).slice(0, 31));
  return wb;
}

function buildPivotExcelWorkbook(rows = [], pivotTables = []) {
  if (!window.XLSX) {
    throw new Error("مكتبة XLSX غير محمّلة");
  }
  const wb = window.XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const enabledTables = pivotTables.filter((t) => t && t.enabled !== false && Array.isArray(t.columns) && t.columns.length > 0);
  enabledTables.forEach((tbl, idx) => {
    const sheetTitle = String(tbl.name || `جدول ${idx + 1}`).slice(0, 31);
    const normalized = normalizeExportRows(rows, tbl.columns);
    const ws = window.XLSX.utils.json_to_sheet(normalized, { header: tbl.columns });
    ws["!cols"] = tbl.columns.map((col) => ({
      wch: Math.min(Math.max(String(col).length + 6, 12), 45)
    }));
    window.XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
  });

  if (wb.SheetNames.length === 0) {
    return buildExcelWorkbookFromRows(rows, EXPORT_COLUMNS_18, "بيانات الجمارك");
  }
  return wb;
}

function buildStatsExcelWorkbook(rows = []) {
  if (!window.XLSX) {
    throw new Error("مكتبة XLSX غير محمّلة");
  }
  const stats = computeStatisticsFromRows(rows);
  const wb = window.XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const summaryRows = [
    { "المؤشر الإحصائي": "إجمالي السجلات المطابقة", "القيمة": stats.total_records },
    { "المؤشر الإحصائي": "عدد البيانات الجمركية الفريدة", "القيمة": stats.unique_statements },
    { "المؤشر الإحصائي": "إجمالي الوزن الصافي", "القيمة": stats.total_net_weight },
    { "المؤشر الإحصائي": "متوسط سعر الطن", "القيمة": stats.avg_ton_price },
    { "المؤشر الإحصائي": "وسيط سعر الطن", "القيمة": stats.median_ton_price },
    { "المؤشر الإحصائي": "أدنى سعر طن", "القيمة": stats.min_ton_price },
    { "المؤشر الإحصائي": "أعلى سعر طن", "القيمة": stats.max_ton_price }
  ];
  const wsSummary = window.XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 32 }, { wch: 22 }];
  window.XLSX.utils.book_append_sheet(wb, wsSummary, "الملخص الإحصائي");

  if (stats.currency_breakdown && stats.currency_breakdown.length > 0) {
    const wsCurr = window.XLSX.utils.json_to_sheet(stats.currency_breakdown);
    wsCurr["!cols"] = [{ wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 20 }];
    window.XLSX.utils.book_append_sheet(wb, wsCurr, "حسب العملة");
  }

  return wb;
}

function triggerWorkbookDownload(wb, fileName = "customs_report.xlsx") {
  if (!window.XLSX) {
    throw new Error("مكتبة XLSX غير محمّلة");
  }
  const finalName = fileName.toLowerCase().endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
  window.XLSX.writeFile(wb, finalName);
  return finalName;
}

async function buildPdfBytesFromRows(rows = [], columns = EXPORT_COLUMNS_18) {
  if (!window.PDFLib) {
    throw new Error("مكتبة PDF-LIB غير محمّلة");
  }
  const { PDFDocument, rgb, PageSizes } = window.PDFLib;
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([PageSizes.A4[1], PageSizes.A4[0]]);
  const { height } = page.getSize();

  let embeddedFont = null;
  try {
    const fontBytes = await fetch("./fonts/Amiri-Regular.ttf").then((res) => res.arrayBuffer());
    if (window.fontkit && typeof pdfDoc.registerFontkit === "function") {
      pdfDoc.registerFontkit(window.fontkit);
      embeddedFont = await pdfDoc.embedFont(fontBytes);
    }
  } catch (_) {}

  const normalized = normalizeExportRows(rows, columns);
  const titleText = `Customs Report - Rows: ${normalized.length} | Columns: ${columns.length}`;
  page.drawText(titleText, {
    x: 24,
    y: height - 34,
    size: 11,
    ...(embeddedFont ? { font: embeddedFont } : {}),
    color: rgb(0.12, 0.16, 0.23)
  });

  const maxPreviewRows = Math.min(normalized.length, 35);
  let yCursor = height - 62;
  for (let i = 0; i < maxPreviewRows; i += 1) {
    if (yCursor < 24) break;
    const r = normalized[i];
    const summaryLine = columns
      .slice(0, 6)
      .map((c) => `${c}: ${r[c]}`)
      .join(" | ");
    page.drawText(summaryLine.slice(0, 140), {
      x: 24,
      y: yCursor,
      size: 8,
      ...(embeddedFont ? { font: embeddedFont } : {}),
      color: rgb(0.2, 0.25, 0.33)
    });
    yCursor -= 14;
  }

  return await pdfDoc.save();
}

async function triggerPdfDownload(rows = [], columns = EXPORT_COLUMNS_18, fileName = "customs_report.pdf") {
  const bytes = await buildPdfBytesFromRows(rows, columns);
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const finalName = fileName.toLowerCase().endsWith(".pdf") ? fileName : `${fileName}.pdf`;
  const a = document.createElement("a");
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return finalName;
}

if (typeof window !== "undefined") {
  window.CustomsExporters = {
    normalizeExportRows,
    buildExcelWorkbookFromRows,
    buildPivotExcelWorkbook,
    buildStatsExcelWorkbook,
    triggerWorkbookDownload,
    buildPdfBytesFromRows,
    triggerPdfDownload
  };
}
