const DB_EXTERNAL_PATH = "/storage/emulated/0/Sakher2027/2027/costoms.db";
const DEFAULT_SAVE_DIR = "/storage/emulated/0/Sakher2027/2027/تقارير نتايج البحث";
const BATCH_SIZE = 250;

const DISPLAY_COLUMNS = [
  "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
  "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
  "العملة", "المنشأ", "عدد الوحدات السعرية",
  "الباركود", "ر.ص", "البند التعريفي",
  "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي", "المخلص"
];

const EXPORT_COLUMNS_18 = [
  "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
  "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
  "العملة", "المنشأ", "عدد الوحدات السعرية",
  "الباركود", "ر.ص", "البند التعريفي",
  "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي"
];

const INVALID_STR_SET = new Set(["", "-", "None", "none", "nan", "NaN", "NULL", "null"]);

class CustomsDbEngine {
  constructor() {
    this.db = null;
    this.tableName = "users";
    this.existingCols = new Set();
    this.rsColumnName = "ر.ض.للمستورد";
  }

  async init() {
    const cap = window.Capacitor;
    if (!cap || !cap.Plugins || !cap.Plugins.CapacitorSQLite) {
      console.warn("CapacitorSQLite غير متاح في بيئة المتصفح العادية.");
      return;
    }
    const { CapacitorSQLite } = cap.Plugins;

    if (cap.Plugins.Filesystem && cap.Plugins.Filesystem.requestPermissions) {
      try { await cap.Plugins.Filesystem.requestPermissions(); } catch (_) {}
    }

    await CapacitorSQLite.checkConnectionsConsistency({ dbNames: ["costoms"], readonly: false });
    const isConn = await CapacitorSQLite.isConnection({ dbName: "costoms", readonly: false });

    if (isConn.result) {
      this.db = await CapacitorSQLite.retrieveConnection({ dbName: "costoms", readonly: false });
    } else {
      try {
        await CapacitorSQLite.addSQLite({
          database: "costoms",
          version: 1,
          encrypted: false,
          mode: "no-encryption",
          readonly: false,
          iosIsEncryption: false,
          androidIsEncryption: false
        });
      } catch (_) {}

      this.db = await CapacitorSQLite.createConnection({
        database: "costoms",
        version: 1,
        encrypted: false,
        mode: "no-encryption",
        readonly: false
      });
      await this.db.open();
    }

    await this.detectTableAndColumns();
    await this.ensureIndexes();
  }

  async detectTableAndColumns() {
    if (!this.db) return;
    const res = await this.db.query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name != 'sqlite_sequence';"
    );
    const tables = (res.values || []).map(r => r.name);
    if (tables.length > 0) {
      this.tableName = tables.includes("users") ? "users" : tables[0];
    }

    const info = await this.db.query(`PRAGMA table_info("${this.tableName}");`);
    this.existingCols = new Set((info.values || []).map(r => r.name));

    for (const cand of ["ر.ض.للمستورد", "رقم ضريبة المستورد", "الرقم الضريبي", "ر.ض", "ر.ص"]) {
      if (this.existingCols.has(cand)) {
        this.rsColumnName = cand;
        break;
      }
    }
  }

  async ensureIndexes() {
    if (!this.db) return;
    const indexDefs = [
      `CREATE INDEX IF NOT EXISTS idx_statement_date ON "${this.tableName}"("تاريخ البيان");`,
      `CREATE INDEX IF NOT EXISTS idx_statement_no ON "${this.tableName}"("رقم البيان");`,
      `CREATE INDEX IF NOT EXISTS idx_barcode ON "${this.tableName}"("الباركود");`,
      `CREATE INDEX IF NOT EXISTS idx_tariff ON "${this.tableName}"("البند التعريفي");`,
      `CREATE INDEX IF NOT EXISTS idx_importer ON "${this.tableName}"("المستورد");`,
      `CREATE INDEX IF NOT EXISTS idx_origin ON "${this.tableName}"("المنشأ");`,
      `CREATE INDEX IF NOT EXISTS idx_center ON "${this.tableName}"("المركز");`
    ];
    for (const sql of indexDefs) {
      try {
        const match = sql.match(/\("([^"]+)"\)/);
        if (this.existingCols.size === 0 || (match && this.existingCols.has(match[1]))) {
          await this.db.execute(sql);
        }
      } catch (_) {}
    }
  }

  normalizeArabic(text, removeSpaces = false) {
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

  parseNumber(rawVal) {
    if (rawVal === null || rawVal === undefined) return null;
    const cleaned = String(rawVal).replace(/,/g, "").replace(/٬/g, "").trim();
    if (!cleaned || INVALID_STR_SET.has(cleaned)) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }

  isEmptyOrZeroPackages(rawVal) {
    if (rawVal === null || rawVal === undefined) return true;
    const cleaned = String(rawVal).replace(/,/g, "").replace(/٬/g, "").trim();
    if (!cleaned || INVALID_STR_SET.has(cleaned)) return true;
    const num = this.parseNumber(cleaned);
    return num !== null && num === 0;
  }

  formatTwoDecimals(num) {
    return Number(num).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  processRowData(rowDict) {
    const processed = { ...rowDict };

    const rawPkg = processed["عدد الطرد"];
    if (this.isEmptyOrZeroPackages(rawPkg)) {
      const lastPkg = processed[" الطرود"];
      if (lastPkg !== null && lastPkg !== undefined && !INVALID_STR_SET.has(String(lastPkg).trim())) {
        processed["عدد الطرد"] = lastPkg;
      }
    }

    const val = this.parseNumber(processed["القيمة بالاجنبي"]);
    const units = this.parseNumber(processed["عدد الوحدات السعرية"]);
    processed["سعر الوحدة السعرية"] =
      val !== null && units !== null && units !== 0
        ? this.formatTwoDecimals(Math.round((val / units) * 100) / 100)
        : "-";

    const packages = this.parseNumber(processed["عدد الطرد"]);
    processed["سعر الطرد"] =
      val !== null && packages !== null && packages !== 0
        ? this.formatTwoDecimals(Math.round((val / packages) * 100) / 100)
        : "-";

    return processed;
  }

  buildConditions(criteria = {}) {
    const conditions = [];
    const params = [];

    if (criteria.barcode) {
      const valStr = String(criteria.barcode).trim();
      if (/^\d{13}$/.test(valStr)) {
        conditions.push('"الباركود" = ?');
        params.push(valStr);
      } else {
        conditions.push('"الباركود" LIKE ?');
        params.push(`%${valStr}%`);
      }
    }

    if (criteria.statement_no) {
      const valStmt = String(criteria.statement_no).trim();
      const digitsOnly = valStmt.replace(/\D/g, "");
      if (digitsOnly) {
        conditions.push('("رقم البيان" = ? OR "رقم البيان" = ? OR "رقم البيان" = ?)');
        params.push(digitsOnly, "C" + digitsOnly, "c" + digitsOnly);
      } else {
        conditions.push('"رقم البيان" = ?');
        params.push(valStmt);
      }
    }

    if (criteria.brand) {
      conditions.push('"الماركة" LIKE ?');
      params.push(`%${criteria.brand}%`);
    }

    if (criteria.tariff) {
      conditions.push('"البند التعريفي" LIKE ?');
      params.push(`${criteria.tariff}%`);
    }

    if (criteria.statement_year) {
      conditions.push(`
        (CASE WHEN typeof("تاريخ البيان") = 'integer'
         THEN strftime('%Y', "تاريخ البيان", 'unixepoch')
         ELSE strftime('%Y', REPLACE("تاريخ البيان", '/', '-'))
         END) = ?
      `);
      params.push(String(criteria.statement_year).trim());
    }

    if (criteria.description) {
      const rawDesc = String(criteria.description);
      let termsStr = rawDesc, matchMode = "AND", exclusionStr = "";
      if (rawDesc.includes("|||")) {
        const parts = rawDesc.split("|||");
        termsStr = parts[0] || "";
        matchMode = parts[1] || "AND";
        exclusionStr = parts[2] || "";
      }

      const terms = termsStr.split(",").map(t => this.normalizeArabic(t.trim())).filter(Boolean);
      if (terms.length > 0) {
        const termConds = terms.map(term => {
          params.push(`%${term}%`);
          return '"وصف البضاعه" LIKE ?';
        });
        conditions.push("(" + termConds.join(matchMode === "OR" ? " OR " : " AND ") + ")");
      }

      const exclusions = exclusionStr.split(",").map(e => this.normalizeArabic(e.trim())).filter(Boolean);
      for (const exc of exclusions) {
        conditions.push('"وصف البضاعه" NOT LIKE ?');
        params.push(`%${exc}%`);
      }
    }

    if (criteria.from_date) {
      conditions.push(`
        (CASE WHEN typeof("تاريخ البيان") = 'integer'
         THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch')
         ELSE REPLACE("تاريخ البيان", '/', '-') END) >= ?
      `);
      params.push(criteria.from_date);
    }

    if (criteria.to_date) {
      conditions.push(`
        (CASE WHEN typeof("تاريخ البيان") = 'integer'
         THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch')
         ELSE REPLACE("تاريخ البيان", '/', '-') END) <= ?
      `);
      params.push(criteria.to_date);
    }

    const chapters = Array.isArray(criteria.chapter)
      ? criteria.chapter
      : (typeof criteria.chapter === "string" ? criteria.chapter.split(",").map(s => s.trim()).filter(Boolean) : []);
    if (chapters.length > 0) {
      const chapConds = chapters.map(ch => {
        params.push(`${ch}%`);
        return '"البند التعريفي" LIKE ?';
      });
      conditions.push("(" + chapConds.join(" OR ") + ")");
    }

    if (Array.isArray(criteria.rs_importer) && criteria.rs_importer.length > 0) {
      const ph = criteria.rs_importer.map(() => "?").join(",");
      conditions.push(`TRIM("${this.rsColumnName}") IN (${ph})`);
      criteria.rs_importer.forEach(v => params.push(String(v).trim()));
    } else if (typeof criteria.rs_importer === "string" && criteria.rs_importer.trim()) {
      conditions.push(`TRIM("${this.rsColumnName}") = TRIM(?)`);
      params.push(criteria.rs_importer.trim());
    }

    if (criteria.importer) {
      conditions.push('"المستورد" LIKE ?');
      params.push(`%${criteria.importer}%`);
    }

    if (criteria.appraiser) {
      conditions.push('"المصفي" LIKE ?');
      params.push(`%${criteria.appraiser}%`);
    }

    if (Array.isArray(criteria.origin) && criteria.origin.length > 0) {
      const ph = criteria.origin.map(() => "?").join(",");
      conditions.push(`UPPER(TRIM("المنشأ")) IN (${ph})`);
      criteria.origin.forEach(v => params.push(String(v).trim().toUpperCase()));
    } else if (typeof criteria.origin === "string" && criteria.origin.trim()) {
      conditions.push('UPPER(TRIM("المنشأ")) = UPPER(TRIM(?))');
      params.push(criteria.origin.trim());
    }

    if (criteria.center) {
      conditions.push('TRIM("المركز") = TRIM(?)');
      params.push(criteria.center);
    }

    return { conditions, params };
  }

  colExpr(name, fallback = "NULL") {
    return this.existingCols.has(name) ? `"${name}"` : `${fallback} AS "${name}"`;
  }

  async getTotalCount(criteria) {
    const { conditions, params } = this.buildConditions(criteria);
    let sql = `SELECT COUNT(*) AS cnt FROM "${this.tableName}" WHERE 1=1`;
    if (conditions.length) sql += " AND " + conditions.join(" AND ");
    const res = await this.db.query(sql, params);
    return res.values && res.values[0] ? Number(res.values[0].cnt || 0) : 0;
  }

  async fetchPageRecords(criteria, page = 1, pageSize = 50) {
    const { conditions, params } = this.buildConditions(criteria);
    const selectParts = [
      this.colExpr("المخلص"), this.colExpr("المصفي"), this.colExpr("المستورد"),
      this.colExpr("الوزن الصافي"), this.colExpr("عدد الطرد"), this.colExpr(" الطرود"),
      this.colExpr("الفئة"), this.colExpr("البند التعريفي"), this.colExpr("ر.ص"),
      this.colExpr("الباركود"), this.colExpr("الوحدات الاضافية"), this.colExpr("عدد الوحدات السعرية"),
      this.colExpr("المنشأ"), this.colExpr("العملة"), this.colExpr("القيمة بالاجنبي"),
      this.colExpr("سعر الطن"), this.colExpr("الماركة"), this.colExpr("وصف البضاعه"),
      `COALESCE(CASE WHEN typeof("تاريخ البيان") = 'integer'
       THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch')
       ELSE REPLACE("تاريخ البيان", '/', '-') END, '') AS "تاريخ البيان"`,
      this.colExpr("رقم البيان"), this.colExpr("المركز"), this.colExpr("id")
    ];

    let sql = `SELECT ${selectParts.join(", ")} FROM "${this.tableName}" WHERE 1=1`;
    if (conditions.length) sql += " AND " + conditions.join(" AND ");
    sql += ' ORDER BY "تاريخ البيان" DESC LIMIT ? OFFSET ?';

    const offset = (page - 1) * pageSize;
    const res = await this.db.query(sql, [...params, pageSize, offset]);
    return (res.values || []).map(r => this.processRowData(r));
  }

  async iterateBatches(criteria, columnsToSelect, onBatch, maxTotal = null) {
    const { conditions, params } = this.buildConditions(criteria);
    const selectParts = columnsToSelect.map(col => {
      if (col === "تاريخ البيان") {
        return `COALESCE(CASE WHEN typeof("تاريخ البيان") = 'integer'
          THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch')
          ELSE REPLACE("تاريخ البيان", '/', '-') END, '') AS "تاريخ البيان"`;
      }
      return this.colExpr(col);
    });

    let baseSql = `SELECT ${selectParts.join(", ")} FROM "${this.tableName}" WHERE 1=1`;
    if (conditions.length) baseSql += " AND " + conditions.join(" AND ");
    baseSql += ' ORDER BY "تاريخ البيان" DESC LIMIT ? OFFSET ?';

    let offset = 0;
    let processedCount = 0;

    while (true) {
      const limit = maxTotal ? Math.min(BATCH_SIZE, maxTotal - processedCount) : BATCH_SIZE;
      if (limit <= 0) break;

      const res = await this.db.query(baseSql, [...params, limit, offset]);
      const rows = res.values || [];
      if (rows.length === 0) break;

      await onBatch(rows);
      processedCount += rows.length;
      offset += rows.length;

      if (rows.length < limit) break;
    }
  }

  async getUniqueValues(columnName, queryText = "") {
    const col = columnName === "__RS__" ? this.rsColumnName : columnName;
    if (!this.existingCols.has(col)) return [];
    let sql = `SELECT DISTINCT "${col}" AS val FROM "${this.tableName}" WHERE "${col}" IS NOT NULL AND TRIM("${col}") != ''`;
    const params = [];
    if (queryText) {
      sql += ` AND "${col}" LIKE ?`;
      params.push(`%${queryText}%`);
    }
    sql += ` ORDER BY "${col}" ASC LIMIT 100`;
    const res = await this.db.query(sql, params);
    return (res.values || []).map(r => String(r.val).trim()).filter(Boolean);
  }

  async getRecordDetails(recordId) {
    const res = await this.db.query(`SELECT * FROM "${this.tableName}" WHERE id = ? LIMIT 1;`, [recordId]);
    if (res.values && res.values[0]) {
      return this.processRowData(res.values[0]);
    }
    return null;
  }

  getColumns() {
    return Array.from(this.existingCols);
  }

  async computeStatistics(criteria) {
    const statsCols = [
      "رقم البيان", "سعر الطن", "الوزن الصافي", "القيمة بالاجنبي",
      "العملة", "وصف البضاعه", "الماركة", "المركز", "المنشأ", "المستورد"
    ];

    let totalRecords = 0;
    const uniqueStatements = new Set();
    const tonPrices = [];
    let totalNetWeight = 0;
    let validWeightCount = 0;

    const currencyStats = new Map();
    const descCount = new Map();
    const brandCount = new Map();
    const centerCount = new Map();
    const originCount = new Map();
    const importerCount = new Map();

    const incMap = (map, key) => {
      if (!key) return;
      map.set(key, (map.get(key) || 0) + 1);
    };
    const cleanStr = v => {
      if (v === null || v === undefined) return "";
      const s = String(v).trim();
      return INVALID_STR_SET.has(s) ? "" : s;
    };

    await this.iterateBatches(criteria, statsCols, async (rows) => {
      for (const r of rows) {
        totalRecords++;
        const stmtNo = cleanStr(r["رقم البيان"]);
        if (stmtNo) uniqueStatements.add(stmtNo);

        const tonVal = this.parseNumber(r["سعر الطن"]);
        if (tonVal !== null && tonVal > 0) tonPrices.push(tonVal);

        let weightVal = this.parseNumber(r["الوزن الصافي"]);
        if (weightVal !== null && weightVal > 0) {
          totalNetWeight += weightVal;
          validWeightCount++;
        } else {
          weightVal = 0;
        }

        let foreignVal = this.parseNumber(r["القيمة بالاجنبي"]);
        if (foreignVal === null || foreignVal < 0) foreignVal = 0;

        const curr = cleanStr(r["العملة"]).toUpperCase() || "غير محدد";
        const cEntry = currencyStats.get(curr) || { count: 0, total_value: 0, total_weight: 0 };
        cEntry.count += 1;
        cEntry.total_value += foreignVal;
        cEntry.total_weight += weightVal;
        currencyStats.set(curr, cEntry);

        incMap(descCount, cleanStr(r["وصف البضاعه"]));
        incMap(brandCount, cleanStr(r["الماركة"]));
        incMap(centerCount, cleanStr(r["المركز"]));
        incMap(originCount, cleanStr(r["المنشأ"]).toUpperCase());
        incMap(importerCount, cleanStr(r["المستورد"]));
      }
    });

    tonPrices.sort((a, b) => a - b);
    const avgTon = tonPrices.length ? Math.round((tonPrices.reduce((a, b) => a + b, 0) / tonPrices.length) * 100) / 100 : 0;
    const mid = Math.floor(tonPrices.length / 2);
    const medianTon = tonPrices.length
      ? Math.round(((tonPrices.length % 2 !== 0 ? tonPrices[mid] : (tonPrices[mid - 1] + tonPrices[mid]) / 2)) * 100) / 100
      : 0;
    const minTon = tonPrices.length ? Math.round(tonPrices[0] * 100) / 100 : 0;
    const maxTon = tonPrices.length ? Math.round(tonPrices[tonPrices.length - 1] * 100) / 100 : 0;

    const buildTop = (map, limit = 8) =>
      Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([value, count]) => ({
          value,
          count,
          pct: totalRecords ? Math.round((count / totalRecords) * 1000) / 10 : 0
        }));

    const currencyBreakdown = Array.from(currencyStats.entries())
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
      top_descriptions: buildTop(descCount, 8),
      top_brands: buildTop(brandCount, 8),
      top_centers: buildTop(centerCount, 8),
      top_origins: buildTop(originCount, 8),
      top_importers: buildTop(importerCount, 8)
    };
  }
}

window.dbEngine = new CustomsDbEngine();
