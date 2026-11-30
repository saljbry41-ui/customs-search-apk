(function () {
  const BATCH_SIZE = 200;
  const EXPORT_COLUMNS_18 = [
    "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
    "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
    "العملة", "المنشأ", "عدد الوحدات السعرية",
    "الباركود", "ر.ص", "البند التعريفي",
    "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي"
  ];
  const DISPLAY_COLUMNS = [...EXPORT_COLUMNS_18, "المخلص"];
  const STATS_COLUMNS = [
    "رقم البيان", "سعر الطن", "الوزن الصافي", "القيمة بالاجنبي",
    "العملة", "وصف البضاعه", "الماركة", "المركز", "المنشأ", "المستورد"
  ];
  const INVALID_SET = new Set(["", "-", "None", "none", "nan", "NaN", "NULL", "null"]);

  function getPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CustomsNative
      ? window.Capacitor.Plugins.CustomsNative
      : null;
  }

  function parseNum(val) {
    if (val === null || val === undefined) return null;
    const s = String(val).replace(/,/g, "").replace(/٬/g, "").trim();
    if (!s || INVALID_SET.has(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function isEmptyOrZeroPkg(val) {
    if (val === null || val === undefined) return true;
    const s = String(val).replace(/,/g, "").replace(/٬/g, "").trim();
    if (!s || INVALID_SET.has(s)) return true;
    const n = parseNum(s);
    return n !== null && n === 0;
  }

  function processRowData(rowDict) {
    const p = Object.assign({}, rowDict);
    if (isEmptyOrZeroPkg(p["عدد الطرد"])) {
      const lastPkg = p[" الطرود"];
      if (lastPkg !== null && lastPkg !== undefined && !INVALID_SET.has(String(lastPkg).trim())) {
        p["عدد الطرد"] = lastPkg;
      }
    }
    const val = parseNum(p["القيمة بالاجنبي"]);
    const units = parseNum(p["عدد الوحدات السعرية"]);
    p["سعر الوحدة السعرية"] =
      val !== null && units !== null && units !== 0
        ? (Math.round((val / units) * 100) / 100).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })
        : "-";

    const packages = parseNum(p["عدد الطرد"]);
    p["سعر الطرد"] =
      val !== null && packages !== null && packages !== 0
        ? (Math.round((val / packages) * 100) / 100).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })
        : "-";

    return p;
  }

  async function fetchAllBatched(criteria, columns) {
    const plugin = getPlugin();
    if (!plugin) return [];
    const all = [];
    let offset = 0;
    while (true) {
      const res = await plugin.fetchBatch(Object.assign({}, criteria, {
        offset,
        limit: BATCH_SIZE,
        columns
      }));
      const batch = (res && res.rows) || [];
      all.push(...batch);
      if (!res || !res.has_more || batch.length < BATCH_SIZE) break;
      offset += BATCH_SIZE;
    }
    return all;
  }

  async function computeStatisticsLocal(criteria) {
    const rows = await fetchAllBatched(criteria, STATS_COLUMNS);
    const totalRecords = rows.length;
    const uniqueStatements = new Set();
    const tonPrices = [];
    let totalNetWeight = 0;
    let validWeightCount = 0;

    const currencyStats = {};
    const descCount = {};
    const brandCount = {};
    const centerCount = {};
    const originCount = {};
    const importerCount = {};

    const clean = (v) => {
      if (v === null || v === undefined) return "";
      const s = String(v).trim();
      return INVALID_SET.has(s) ? "" : s;
    };
    const inc = (map, k) => { if (k) map[k] = (map[k] || 0) + 1; };

    for (const r of rows) {
      const stmt = clean(r["رقم البيان"]);
      if (stmt) uniqueStatements.add(stmt);

      const ton = parseNum(r["سعر الطن"]);
      if (ton !== null && ton > 0) tonPrices.push(ton);

      let w = parseNum(r["الوزن الصافي"]);
      if (w !== null && w > 0) {
        totalNetWeight += w;
        validWeightCount++;
      } else {
        w = 0;
      }

      let fv = parseNum(r["القيمة بالاجنبي"]);
      if (fv === null || fv < 0) fv = 0;

      const curr = clean(r["العملة"]).toUpperCase() || "غير محدد";
      if (!currencyStats[curr]) currencyStats[curr] = { count: 0, total_value: 0, total_weight: 0 };
      currencyStats[curr].count += 1;
      currencyStats[curr].total_value += fv;
      currencyStats[curr].total_weight += w;

      inc(descCount, clean(r["وصف البضاعه"]));
      inc(brandCount, clean(r["الماركة"]));
      inc(centerCount, clean(r["المركز"]));
      inc(originCount, clean(r["المنشأ"]).toUpperCase());
      inc(importerCount, clean(r["المستورد"]));
    }

    let avgTon = 0, medianTon = 0, minTon = 0, maxTon = 0;
    if (tonPrices.length > 0) {
      avgTon = Math.round((tonPrices.reduce((a, b) => a + b, 0) / tonPrices.length) * 100) / 100;
      const sorted = [...tonPrices].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      medianTon = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      medianTon = Math.round(medianTon * 100) / 100;
      minTon = Math.round(sorted[0] * 100) / 100;
      maxTon = Math.round(sorted[sorted.length - 1] * 100) / 100;
    }

    const topList = (map, limit = 8) =>
      Object.entries(map)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([value, count]) => ({
          value,
          count,
          pct: totalRecords ? Math.round((count / totalRecords) * 1000) / 10 : 0
        }));

    const currencyBreakdown = Object.entries(currencyStats)
      .sort((a, b) => (b[1].total_value - a[1].total_value) || (b[1].count - a[1].count))
      .map(([currency, info]) => ({
        currency,
        count: info.count,
        pct: totalRecords ? Math.round((info.count / totalRecords) * 1000) / 10 : 0,
        total_value: Math.round(info.total_value * 100) / 100,
        total_weight: Math.round(info.total_weight * 100) / 100
      }));

    return {
      total_records: totalRecords,
      unique_statements: uniqueStatements.size,
      valid_ton_count: tonPrices.length,
      avg_ton_price: avgTon,
      median_ton_price: medianTon,
      min_ton_price: minTon,
      max_ton_price: maxTon,
      total_net_weight: Math.round(totalNetWeight * 100) / 100,
      valid_weight_count: validWeightCount,
      currency_breakdown: currencyBreakdown,
      top_descriptions: topList(descCount, 8),
      top_brands: topList(brandCount, 8),
      top_centers: topList(centerCount, 8),
      top_origins: topList(originCount, 8),
      top_importers: topList(importerCount, 8)
    };
  }

  function buildCsvBase64(rows, columns) {
    const esc = (v) => {
      const s = v === null || v === undefined || INVALID_SET.has(String(v).trim()) ? "-" : String(v).trim();
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [columns.map(esc).join(",")];
    for (const r of rows) {
      const p = processRowData(r);
      lines.push(columns.map((c) => esc(p[c])).join(","));
    }
    const utf8Bytes = new TextEncoder().encode("\uFEFF" + lines.join("\n"));
    let bin = "";
    for (let i = 0; i < utf8Bytes.length; i++) bin += String.fromCharCode(utf8Bytes[i]);
    return btoa(bin);
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (url, options = {}) {
    const plugin = getPlugin();
    if (!plugin || typeof url !== "string" || !url.startsWith("/api/")) {
      return origFetch(url, options);
    }
    const body = options.body ? JSON.parse(options.body) : {};
    const ok = (payload) => ({
      ok: true,
      status: 200,
      json: async () => payload
    });

    if (url === "/api/rs_importers") {
      const r = await plugin.getUniqueColumnValues({ column: "ر.ض.للمستورد", query: body.query || "" });
      return ok({ success: true, items: r.items || [] });
    }
    if (url === "/api/appraisers") {
      const r = await plugin.getUniqueColumnValues({ column: "المصفي", query: body.query || "" });
      return ok({ success: true, items: r.items || [] });
    }
    if (url === "/api/centers") {
      const r = await plugin.getUniqueColumnValues({ column: "المركز", query: body.query || "" });
      return ok({ success: true, items: r.items || [] });
    }
    if (url === "/api/importers") {
      const q = body.query || "";
      if (q.length < 3) return ok({ success: true, items: [] });
      const r = await plugin.getUniqueColumnValues({ column: "المستورد", query: q });
      return ok({ success: true, items: r.items || [] });
    }
    if (url === "/api/origins_db") {
      const r = await plugin.getUniqueColumnValues({ column: "المنشأ", query: body.query || "" });
      return ok({ success: true, items: r.items || [] });
    }
    if (url === "/api/db_columns") {
      const r = await plugin.getTableColumns({});
      return ok({ success: true, columns: r.columns || [] });
    }
    if (url === "/api/list_dirs") {
      return ok(await plugin.listDirectories({ path: body.path || "" }));
    }
    if (url === "/api/record_details") {
      const r = await plugin.getRecordById({ id: String(body.id) });
      return ok(r);
    }
    if (url === "/api/search") {
      const r = await plugin.queryPage(Object.assign({}, body, { page_size: 50 }));
      return ok({
        results: (r.results || []).map(processRowData),
        total_records: r.total_records || 0,
        total_pages: r.total_pages || 1,
        current_page: r.current_page || 1,
        columns: DISPLAY_COLUMNS
      });
    }
    if (url === "/api/stats") {
      const stats = await computeStatisticsLocal(body);
      return ok({ success: true, stats });
    }
    if (url === "/api/export") {
      if (body.type === "pdf" && typeof plugin.generateArabicPdf === "function") {
        const pdfRes = await plugin.generateArabicPdf(Object.assign({}, body, {
          target_dir: body.target_dir || "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث",
          file_name: body.file_name || `customs_report_${Date.now()}.pdf`
        }));
        return ok({
          success: !!pdfRes.success,
          message: `تم إنشاء ملف PDF بنجاح في: ${pdfRes.path}`,
          error: ""
        });
      }
      const rows = await fetchAllBatched(body, DISPLAY_COLUMNS);
      if (!rows.length) return ok({ success: false, error: "لا توجد نتائج لتصديرها" });
      const baseName = (body.file_name || `customs_report_${Date.now()}`).replace(/\.(xlsx|pdf)$/i, "");
      const outName = `${baseName}.csv`;
      const b64 = buildCsvBase64(rows, EXPORT_COLUMNS_18);
      const saved = await plugin.writeFileBytes({
        target_dir: body.target_dir || "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث",
        file_name: outName,
        base64: b64
      });
      return ok({
        success: !!saved.success,
        message: `تم حفظ التقرير بنجاح في: ${saved.path}`,
        error: ""
      });
    }
    if (url === "/api/pivot_export" || url === "/api/export_stats") {
      const rows = await fetchAllBatched(body, DISPLAY_COLUMNS);
      if (!rows.length) return ok({ success: false, error: "لا توجد نتائج لتصديرها" });
      const baseName = (body.file_name || `customs_report_${Date.now()}`).replace(/\.(xlsx|pdf)$/i, "");
      const outName = `${baseName}.csv`;
      const b64 = buildCsvBase64(rows, EXPORT_COLUMNS_18);
      const saved = await plugin.writeFileBytes({
        target_dir: body.target_dir || "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث",
        file_name: outName,
        base64: b64
      });
      return ok({
        success: !!saved.success,
        message: `تم حفظ التقرير بنجاح في: ${saved.path}`,
        error: ""
      });
    }
    return origFetch(url, options);
  };

  document.addEventListener("DOMContentLoaded", () => {
    const p = getPlugin();
    if (p) p.ensureIndexes({}).catch(() => {});
  });
})();
