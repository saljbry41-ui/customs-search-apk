(function () {
    function resolveDynamicDbPath() {
        try {
            if (window.CustomsTools && typeof window.CustomsTools.getDbPath === 'function') {
                const p = String(window.CustomsTools.getDbPath() || '').trim();
                if (p) return p;
            }
            const stored = (
                localStorage.getItem('customs_db_path') ||
                localStorage.getItem('customs_custom_db_path') ||
                localStorage.getItem('db_path') || ''
            ).trim();
            if (stored) return stored;
        } catch (e) {}
        return '';
    }
    function resolveDynamicSaveDir() {
        const dbp = resolveDynamicDbPath();
        if (dbp && dbp.indexOf('/') !== -1) {
            return dbp.replace(/\/[^\/]+$/, '') + '/تقارير نتايج البحث';
        }
        return '/storage/emulated/0/تقارير نتايج البحث';
    }
    const ARABIC_FONT_PATH = '/storage/emulated/0/Bas/Fonts/Amiri-1.001/Amiri-1.001/Amiri-Regular.ttf';
    const BATCH_SIZE = 500;

    const EXPORT_COLUMNS_18 = [
        "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
        "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
        "العملة", "المنشأ", "عدد الوحدات السعرية",
        "الباركود", "ر.ص", "البند التعريفي",
        "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي"
    ];

    const STATS_REQUIRED_COLUMNS = [
        "رقم البيان", "سعر الطن", "الوزن الصافي", "القيمة بالاجنبي",
        "العملة", "وصف البضاعه", "الماركة", "المركز", "المنشأ", "المستورد"
    ];

    const INVALID_VALUES = new Set(["", "-", "None", "none", "nan", "NaN", "NULL", "null"]);

    let cachedTableName = null;
    let cachedColumns = null;
    let cachedRsColumn = null;
    let indexesEnsured = false;
    let amiriFontLoaded = false;

    function getNative() {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CustomsNative) {
            return window.Capacitor.Plugins.CustomsNative;
        }
        throw new Error("إضافة CustomsNative غير متاحة. تأكد من التشغيل داخل تطبيق أندرويد.");
    }

    async function runSql(sql, params = []) {
        const native = getNative();
        const activeDbPath = resolveDynamicDbPath(); if (!activeDbPath) throw new Error('يرجى تحديد مجلد قاعدة البيانات (costoms.db) أولاً.'); return await native.executeSql({ dbPath: activeDbPath, sql, params });
    }

    function normalizeArabicText(text, removeSpaces = false) {
        if (!text || typeof text !== 'string') return "";
        let s = String(text)
            .replace(/[إأآ]/g, 'ا')
            .replace(/ة/g, 'ه')
            .replace(/ى/g, 'ي')
            .replace(/[\u064B-\u065F\u0670]/g, '');
        if (removeSpaces) {
            s = s.replace(/[-/\\:;|،؛]/g, '').replace(/\s+/g, '');
        } else {
            s = s.replace(/[-/\\:;|،؛]/g, ' ').replace(/\s+/g, ' ').trim();
        }
        return s.toLowerCase();
    }

    function parseNumber(rawVal) {
        if (rawVal === null || rawVal === undefined) return null;
        const s = String(rawVal).replace(/,/g, '').replace(/٬/g, '').trim();
        if (!s || INVALID_VALUES.has(s)) return null;
        const n = Number(s);
        return Number.isFinite(n) ? n : null;
    }

    function isEmptyOrZeroPackages(rawVal) {
        if (rawVal === null || rawVal === undefined) return true;
        const s = String(rawVal).replace(/,/g, '').replace(/٬/g, '').trim();
        if (!s || INVALID_VALUES.has(s)) return true;
        const num = parseNumber(s);
        return num !== null && num === 0;
    }

    function formatTwoDecimals(num) {
        return Number(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function processRowData(rowDict) {
        const processed = { ...rowDict };
        const rawPkg = processed["عدد الطرد"];
        if (isEmptyOrZeroPackages(rawPkg)) {
            const lastPkg = processed[" الطرود"];
            if (lastPkg !== null && lastPkg !== undefined && !INVALID_VALUES.has(String(lastPkg).trim())) {
                processed["عدد الطرد"] = lastPkg;
            }
        }

        const val = parseNumber(processed["القيمة بالاجنبي"]);
        const units = parseNumber(processed["عدد الوحدات السعرية"]);
        if (val !== null && units !== null && units !== 0) {
            processed["سعر الوحدة السعرية"] = formatTwoDecimals(Math.round((val / units) * 100) / 100);
        } else {
            processed["سعر الوحدة السعرية"] = "-";
        }

        const rawPkgPrice = processed["سعر الطرد"];
        const hasPkgPrice = rawPkgPrice !== null && rawPkgPrice !== undefined && String(rawPkgPrice).trim() !== "" && String(rawPkgPrice).trim() !== "-";
        if (processed["عدد الطرد"] === undefined || processed["عدد الطرد"] === null || String(processed["عدد الطرد"]).trim() === "" || String(processed["عدد الطرد"]).trim() === "-") {
            if (processed["الطرود"] !== undefined && processed["الطرود"] !== null && String(processed["الطرود"]).trim() !== "") {
                processed["عدد الطرد"] = processed["الطرود"];
            }
        }
        const packages = parseNumber(processed["عدد الطرد"]);
        if (hasPkgPrice) {
            const pkgNum = parseNumber(rawPkgPrice);
            processed["سعر الطرد"] = pkgNum !== null ? formatTwoDecimals(pkgNum) : String(rawPkgPrice).trim();
        } else if (val !== null && packages !== null && packages !== 0) {
            processed["سعر الطرد"] = formatTwoDecimals(Math.round((val / packages) * 100) / 100);
        } else {
            processed["سعر الطرد"] = "-";
        }

        return processed;
    }

    async function getTableName() {
        if (cachedTableName) return cachedTableName;
        const res = await runSql("SELECT name FROM sqlite_master WHERE type='table' AND name != 'sqlite_sequence';");
        const tables = (res.rows || []).map(r => r.name);
        cachedTableName = tables.includes('users') ? 'users' : (tables[0] || 'users');
        return cachedTableName;
    }

    async function getExistingTableCols() {
        if (cachedColumns) return cachedColumns;
        const tableName = await getTableName();
        const res = await runSql(`PRAGMA table_info(${tableName})`);
        cachedColumns = (res.rows || []).map(r => r.name);
        return cachedColumns;
    }

    async function getRsColumnName() {
        if (cachedRsColumn) return cachedRsColumn;
        const cols = await getExistingTableCols();
        for (const cand of ["ر.ض.للمستورد", "رقم ضريبة المستورد", "الرقم الضريبي", "ر.ض", "ر.ص"]) {
            if (cols.includes(cand)) {
                cachedRsColumn = cand;
                return cand;
            }
        }
        cachedRsColumn = "ر.ض.للمستورد";
        return cachedRsColumn;
    }

    async function ensureDatabaseIndexes() {
        if (indexesEnsured) return;
        indexesEnsured = true;
        try {
            const tableName = await getTableName();
            const queries = [
                `CREATE INDEX IF NOT EXISTS idx_statement_date ON ${tableName}("تاريخ البيان");`,
                `CREATE INDEX IF NOT EXISTS idx_statement_no ON ${tableName}("رقم البيان");`,
                `CREATE INDEX IF NOT EXISTS idx_barcode ON ${tableName}("الباركود");`,
                `CREATE INDEX IF NOT EXISTS idx_tariff ON ${tableName}("البند التعريفي");`,
                `CREATE INDEX IF NOT EXISTS idx_importer ON ${tableName}("المستورد");`,
                `CREATE INDEX IF NOT EXISTS idx_origin ON ${tableName}("المنشأ");`,
                `CREATE INDEX IF NOT EXISTS idx_center ON ${tableName}("المركز");`
            ];
            for (const q of queries) {
                await runSql(q).catch(() => {});
            }
        } catch (_) {}
    }

    async function buildConditions(criteria) {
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
            const digitsOnly = valStmt.replace(/\D/g, '');
            if (digitsOnly) {
                conditions.push('("رقم البيان" = ? OR "رقم البيان" = ? OR "رقم البيان" = ?)');
                params.push(digitsOnly, 'C' + digitsOnly, 'c' + digitsOnly);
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
            conditions.push(`(CASE WHEN typeof("تاريخ البيان") = 'integer' THEN strftime('%Y', "تاريخ البيان", 'unixepoch') ELSE strftime('%Y', REPLACE("تاريخ البيان", '/', '-')) END) = ?`);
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
            const terms = termsStr.split(',').map(t => normalizeArabicText(t)).filter(Boolean);
            if (terms.length) {
                const tc = terms.map(term => {
                    params.push(`%${term}%`);
                    return '"وصف البضاعه" LIKE ?';
                });
                conditions.push(`(${tc.join(matchMode === 'OR' ? ' OR ' : ' AND ')})`);
            }
            const exclusions = exclusionStr.split(',').map(e => normalizeArabicText(e)).filter(Boolean);
            for (const exc of exclusions) {
                conditions.push('"وصف البضاعه" NOT LIKE ?');
                params.push(`%${exc}%`);
            }
        }

        if (criteria.from_date) {
            conditions.push(`(CASE WHEN typeof("تاريخ البيان") = 'integer' THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch') ELSE REPLACE("تاريخ البيان", '/', '-') END) >= ?`);
            params.push(criteria.from_date);
        }

        if (criteria.to_date) {
            conditions.push(`(CASE WHEN typeof("تاريخ البيان") = 'integer' THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch') ELSE REPLACE("تاريخ البيان", '/', '-') END) <= ?`);
            params.push(criteria.to_date);
        }

        if (criteria.chapter) {
            const chapList = Array.isArray(criteria.chapter)
                ? criteria.chapter
                : String(criteria.chapter).split(',').map(c => c.trim()).filter(Boolean);
            if (chapList.length) {
                const cc = chapList.map(ch => {
                    params.push(`${ch}%`);
                    return '"البند التعريفي" LIKE ?';
                });
                conditions.push(`(${cc.join(' OR ')})`);
            }
        }

        if (criteria.rs_importer) {
            const rsCol = await getRsColumnName();
            if (Array.isArray(criteria.rs_importer) && criteria.rs_importer.length) {
                const ph = criteria.rs_importer.map(() => '?').join(',');
                conditions.push(`TRIM("${rsCol}") IN (${ph})`);
                criteria.rs_importer.forEach(v => params.push(String(v).trim()));
            } else if (typeof criteria.rs_importer === 'string' && criteria.rs_importer.trim()) {
                conditions.push(`TRIM("${rsCol}") = TRIM(?)`);
                params.push(criteria.rs_importer.trim());
            }
        }

        if (criteria.importer) {
            conditions.push('"المستورد" LIKE ?');
            params.push(`%${criteria.importer}%`);
        }

        if (criteria.appraiser) {
            conditions.push('"المصفي" LIKE ?');
            params.push(`%${criteria.appraiser}%`);
        }

        if (criteria.origin) {
            if (Array.isArray(criteria.origin) && criteria.origin.length) {
                const ph = criteria.origin.map(() => '?').join(',');
                conditions.push(`UPPER(TRIM("المنشأ")) IN (${ph})`);
                criteria.origin.forEach(v => params.push(String(v).trim().toUpperCase()));
            } else if (typeof criteria.origin === 'string' && criteria.origin.trim()) {
                conditions.push('UPPER(TRIM("المنشأ")) = UPPER(TRIM(?))');
                params.push(criteria.origin.trim());
            }
        }

        if (criteria.center) {
            conditions.push('TRIM("المركز") = TRIM(?)');
            params.push(criteria.center);
        }

        return { conditions, params };
    }

    async function buildSelectParts() {
        const existingCols = new Set(await getExistingTableCols());
        const colExpr = (name) => existingCols.has(name) ? `"${name}"` : `NULL AS "${name}"`;
        return [
            colExpr("المخلص"), colExpr("المصفي"), colExpr("المستورد"),
            colExpr("الوزن الصافي"), colExpr("عدد الطرد"), colExpr("الطرود"),
            colExpr("الفئة"), colExpr("البند التعريفي"), colExpr("ر.ص"),
            colExpr("الباركود"), colExpr("الوحدات الاضافية"), colExpr("عدد الوحدات السعرية"),
            colExpr("المنشأ"), colExpr("العملة"), colExpr("القيمة بالاجنبي"),
            colExpr("سعر الطن"), colExpr("سعر الطرد"), colExpr("الماركة"), colExpr("وصف البضاعه"),
            `COALESCE(CASE WHEN typeof("تاريخ البيان") = 'integer' THEN strftime('%Y-%m-%d', "تاريخ البيان", 'unixepoch') ELSE REPLACE("تاريخ البيان", '/', '-') END, '') AS "تاريخ البيان"`,
            colExpr("رقم البيان"), colExpr("المركز"), colExpr("id")
        ].join(", ");
    }

    async function getTotalCount(criteria) {
        const tableName = await getTableName();
        const { conditions, params } = await buildConditions(criteria);
        let q = `SELECT COUNT(*) AS cnt FROM ${tableName} WHERE 1=1`;
        if (conditions.length) q += " AND " + conditions.join(" AND ");
        const res = await runSql(q, params);
        return (res.rows && res.rows[0]) ? Number(res.rows[0].cnt) : 0;
    }

    async function fetchPageRecords(criteria, page = 1, pageSize = 50) {
        const tableName = await getTableName();
        const selectParts = await buildSelectParts();
        const { conditions, params } = await buildConditions(criteria);
        let q = `SELECT ${selectParts} FROM ${tableName} WHERE 1=1`;
        if (conditions.length) q += " AND " + conditions.join(" AND ");
        q += ' ORDER BY "تاريخ البيان" DESC LIMIT ? OFFSET ?';
        params.push(pageSize, (page - 1) * pageSize);
        const res = await runSql(q, params);
        return res.rows || [];
    }

    async function fetchAllInBatches(criteria, customCols = null) {
        const tableName = await getTableName();
        const existingCols = new Set(await getExistingTableCols());
        const selectParts = customCols
            ? customCols.map(c => existingCols.has(c) ? `"${c}"` : `NULL AS "${c}"`).join(", ")
            : await buildSelectParts();

        const { conditions, params } = await buildConditions(criteria);
        let baseQuery = `SELECT ${selectParts} FROM ${tableName} WHERE 1=1`;
        if (conditions.length) baseQuery += " AND " + conditions.join(" AND ");
        if (!customCols) baseQuery += ' ORDER BY "تاريخ البيان" DESC';

        const allRows = [];
        let offset = 0;
        while (true) {
            const batchQuery = `${baseQuery} LIMIT ? OFFSET ?`;
            const res = await runSql(batchQuery, [...params, BATCH_SIZE, offset]);
            const rows = res.rows || [];
            if (rows.length === 0) break;
            allRows.push(...rows);
            if (rows.length < BATCH_SIZE) break;
            offset += BATCH_SIZE;
        }
        return allRows;
    }

    async function getUniqueColumnValues(columnName, queryText = "") {
        const tableName = await getTableName();
        let sql, params = [];
        if (queryText) {
            sql = `SELECT DISTINCT "${columnName}" AS val FROM ${tableName} WHERE "${columnName}" IS NOT NULL AND TRIM("${columnName}") != '' AND "${columnName}" LIKE ? ORDER BY "${columnName}" ASC LIMIT 100`;
            params.push(`%${queryText}%`);
        } else {
            sql = `SELECT DISTINCT "${columnName}" AS val FROM ${tableName} WHERE "${columnName}" IS NOT NULL AND TRIM("${columnName}") != '' ORDER BY "${columnName}" ASC LIMIT 100`;
        }
        const res = await runSql(sql, params);
        return (res.rows || []).map(r => String(r.val || '').trim()).filter(Boolean);
    }

    function cleanStr(val) {
        if (val === null || val === undefined) return "";
        const s = String(val).trim();
        return INVALID_VALUES.has(s) ? "" : s;
    }

    async function computeStatistics(criteria) {
        const rows = await fetchAllInBatches(criteria, STATS_REQUIRED_COLUMNS);
        const totalRecords = rows.length;
        const uniqueStatements = new Set();
        const tonPrices = [];
        let totalNetWeight = 0;
        let validWeightCount = 0;

        const currencyStats = {};
        const inc = (map, key) => { if (key) map[key] = (map[key] || 0) + 1; };
        const descCounter = {}, brandCounter = {}, centerCounter = {}, originCounter = {}, importerCounter = {};

        for (const r of rows) {
            const stmtNo = cleanStr(r["رقم البيان"]);
            if (stmtNo) uniqueStatements.add(stmtNo);

            const tonVal = parseNumber(r["سعر الطن"]);
            if (tonVal !== null && tonVal > 0) tonPrices.push(tonVal);

            let weightVal = parseNumber(r["الوزن الصافي"]);
            if (weightVal !== null && weightVal > 0) {
                totalNetWeight += weightVal;
                validWeightCount++;
            } else {
                weightVal = 0;
            }

            let foreignVal = parseNumber(r["القيمة بالاجنبي"]);
            if (foreignVal === null || foreignVal < 0) foreignVal = 0;

            const curr = cleanStr(r["العملة"]).toUpperCase() || "غير محدد";
            if (!currencyStats[curr]) currencyStats[curr] = { count: 0, total_value: 0, total_weight: 0 };
            currencyStats[curr].count++;
            currencyStats[curr].total_value += foreignVal;
            currencyStats[curr].total_weight += weightVal;

            inc(descCounter, cleanStr(r["وصف البضاعه"]));
            inc(brandCounter, cleanStr(r["الماركة"]));
            inc(centerCounter, cleanStr(r["المركز"]));
            inc(originCounter, cleanStr(r["المنشأ"]).toUpperCase());
            inc(importerCounter, cleanStr(r["المستورد"]));
        }

        let avgTon = 0, medianTon = 0, minTon = 0, maxTon = 0;
        if (tonPrices.length) {
            tonPrices.sort((a, b) => a - b);
            const sum = tonPrices.reduce((a, b) => a + b, 0);
            avgTon = Math.round((sum / tonPrices.length) * 100) / 100;
            const mid = Math.floor(tonPrices.length / 2);
            medianTon = tonPrices.length % 2 !== 0 ? tonPrices[mid] : (tonPrices[mid - 1] + tonPrices[mid]) / 2;
            medianTon = Math.round(medianTon * 100) / 100;
            minTon = Math.round(tonPrices[0] * 100) / 100;
            maxTon = Math.round(tonPrices[tonPrices.length - 1] * 100) / 100;
        }

        const buildTop = (obj, limit = 8) => Object.entries(obj)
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
            top_descriptions: buildTop(descCounter),
            top_brands: buildTop(brandCounter),
            top_centers: buildTop(centerCounter),
            top_origins: buildTop(originCounter),
            top_importers: buildTop(importerCounter)
        };
    }

    function arrayBufferToBase64(buffer) {
        let binary = '';
        const bytes = new Uint8Array(buffer);
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    async function saveExcelWorkbook(wb, targetDir, fileName) {
        const buffer = await wb.xlsx.writeBuffer();
        const base64 = arrayBufferToBase64(buffer);
        const res = await getNative().writeFileBase64({
            dirPath: targetDir || resolveDynamicSaveDir(),
            fileName,
            base64
        });
        return res.filePath;
    }

    async function generateExcelReport(results, targetDir, fileName) {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('بيانات الجمارك', { views: [{ rightToLeft: true }] });
        const headerRow = ws.addRow(EXPORT_COLUMNS_18);
        headerRow.height = 28;
        headerRow.eachCell(cell => {
            cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0EA5E9' } };
            cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
                cell.border = { top: { style: "thin", color: { argb: "FFD0D5DD" } }, left: { style: "thin", color: { argb: "FFD0D5DD" } }, bottom: { style: "thin", color: { argb: "FFD0D5DD" } }, right: { style: "thin", color: { argb: "FFD0D5DD" } } };
        });

        results.forEach((rawRow, idx) => {
            const pRow = processRowData(rawRow);
            const vals = EXPORT_COLUMNS_18.map(col => {
                const v = pRow[col];
                return (v === null || v === undefined || INVALID_VALUES.has(String(v).trim())) ? '-' : String(v).trim();
            });
            const r = ws.addRow(vals);
            r.height = 22;
            const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF0F9FF';
            r.eachCell(cell => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
                cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
                cell.border = { top: { style: "thin", color: { argb: "FFD0D5DD" } }, left: { style: "thin", color: { argb: "FFD0D5DD" } }, bottom: { style: "thin", color: { argb: "FFD0D5DD" } }, right: { style: "thin", color: { argb: "FFD0D5DD" } } };
            });
        });

        EXPORT_COLUMNS_18.forEach((c, i) => { ws.getColumn(i + 1).width = Math.max(c.length + 6, 15); });
        const finalName = fileName || `customs_report_${Math.floor(Date.now() / 1000)}.xlsx`;
        const path = await saveExcelWorkbook(wb, targetDir, finalName.endsWith('.xlsx') ? finalName : finalName + '.xlsx');
        return { success: true, message: `تم حفظ ملف Excel بنجاح في: ${path}` };
    }

    async function generatePivotExcelReport(results, pivotTables, targetDir, fileName) {
        const wb = new ExcelJS.Workbook();
        for (let tIdx = 0; tIdx < pivotTables.length; tIdx++) {
            const tbl = pivotTables[tIdx];
            const cols = tbl.columns || [];
            if (!cols.length) continue;

            const ws = wb.addWorksheet(String(tbl.name || `جدول ${tIdx + 1}`).slice(0, 30), { views: [{ rightToLeft: true }] });
            const processed = results.map(processRowData);
            processed.sort((a, b) => {
                for (const c of cols) {
                    const va = String(a[c] || '').trim().toLowerCase();
                    const vb = String(b[c] || '').trim().toLowerCase();
                    if (va < vb) return -1;
                    if (va > vb) return 1;
                }
                return 0;
            });

            const headerRow = ws.addRow(cols);
            headerRow.height = 28;
            headerRow.eachCell(cell => {
                cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0EA5E9' } };
                cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
                cell.border = { top: { style: "thin", color: { argb: "FFD0D5DD" } }, left: { style: "thin", color: { argb: "FFD0D5DD" } }, bottom: { style: "thin", color: { argb: "FFD0D5DD" } }, right: { style: "thin", color: { argb: "FFD0D5DD" } } };
            });

            processed.forEach((pRow, idx) => {
                const vals = cols.map(c => {
                    const v = pRow[c];
                    return (v === null || v === undefined || INVALID_VALUES.has(String(v).trim())) ? '-' : String(v).trim();
                });
                const r = ws.addRow(vals);
                r.height = 22;
                const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF0F9FF';
                r.eachCell(cell => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
                    cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
                cell.border = { top: { style: "thin", color: { argb: "FFD0D5DD" } }, left: { style: "thin", color: { argb: "FFD0D5DD" } }, bottom: { style: "thin", color: { argb: "FFD0D5DD" } }, right: { style: "thin", color: { argb: "FFD0D5DD" } } };
                });
            });

            const totalRows = processed.length;
            if (totalRows > 1) {
                for (let cIdx = 1; cIdx <= cols.length; cIdx++) {
                    let r = 2;
                    while (r <= totalRows + 1) {
                        const valCurr = String(ws.getCell(r, cIdx).value || '').trim();
                        if (INVALID_VALUES.has(valCurr)) { r++; continue; }
                        let endR = r;
                        while (endR + 1 <= totalRows + 1 && String(ws.getCell(endR + 1, cIdx).value || '').trim() === valCurr) {
                            endR++;
                        }
                        if (endR > r) {
                            ws.mergeCells(r, cIdx, endR, cIdx);
                            ws.getCell(r, cIdx).alignment = { horizontal: 'center', vertical: 'center', wrapText: true };
                        }
                        r = endR + 1;
                    }
                }
            }
            cols.forEach((c, i) => { ws.getColumn(i + 1).width = Math.max(c.length + 6, 15); });
        }

        const finalName = fileName || `pivot_customs_report_${Math.floor(Date.now() / 1000)}.xlsx`;
        const path = await saveExcelWorkbook(wb, targetDir, finalName.endsWith('.xlsx') ? finalName : finalName + '.xlsx');
        return { success: true, message: `تم حفظ التقرير المحوري Excel بنجاح في: ${path}` };
    }

    async function generateStatsExcel(statsData, targetDir, fileName) {
        const wb = new ExcelJS.Workbook();
        const ws1 = wb.addWorksheet('الملخص الإحصائي', { views: [{ rightToLeft: true }] });
        ws1.addRow(['المؤشر الإحصائي', 'القيمة', 'ملاحظات']);
        ws1.addRow(['إجمالي السجلات المطابقة', statsData.total_records, 'كافة السجلات المطابقة للفلاتر']);
        ws1.addRow(['عدد البيانات الجمركية الفريدة', statsData.unique_statements, 'حسب رقم البيان']);
        ws1.addRow(['إجمالي الوزن الصافي', statsData.total_net_weight, `من ${statsData.valid_weight_count} سجل صالح`]);
        ws1.addRow(['متوسط سعر الطن', statsData.avg_ton_price, `من ${statsData.valid_ton_count} سجل سعري`]);
        ws1.addRow(['وسيط سعر الطن', statsData.median_ton_price, 'القيمة الوسطى لأسعار الطن']);
        ws1.addRow(['أدنى سعر طن', statsData.min_ton_price, 'الحد الأدنى']);
        ws1.addRow(['أعلى سعر طن', statsData.max_ton_price, 'الحد الأقصى']);

        ws1.addRow([]);
        ws1.addRow(['العملة', 'إجمالي القيمة بالأجنبي', 'إجمالي الوزن الصافي', 'عدد السجلات (النسبة %)']);
        (statsData.currency_breakdown || []).forEach(c => {
            ws1.addRow([c.currency, c.total_value, c.total_weight, `${c.count} (${c.pct}%)`]);
        });

        ws1.eachRow(row => {
            row.eachCell(cell => {
                cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
                cell.border = { top: { style: "thin", color: { argb: "FFD0D5DD" } }, left: { style: "thin", color: { argb: "FFD0D5DD" } }, bottom: { style: "thin", color: { argb: "FFD0D5DD" } }, right: { style: "thin", color: { argb: "FFD0D5DD" } } };
            });
        });
        const finalName = fileName || `stats_summary_${Math.floor(Date.now() / 1000)}.xlsx`;
        const path = await saveExcelWorkbook(wb, targetDir, finalName.endsWith('.xlsx') ? finalName : finalName + '.xlsx');
        return { success: true, message: `تم حفظ الملخص الإحصائي بنجاح في: ${path}` };
    }

        let customPdfVfs = null;
    let customPdfFonts = null;

    async function ensureArabicPdfFont() {
        if (customPdfVfs) return;
        customPdfVfs = Object.assign({}, (window.pdfMake && window.pdfMake.vfs) ? window.pdfMake.vfs : {});
        customPdfFonts = {
            Roboto: {
                normal: "Roboto-Regular.ttf",
                bold: "Roboto-Medium.ttf",
                italics: "Roboto-Italic.ttf",
                bolditalics: "Roboto-MediumItalic.ttf"
            }
        };
        try {
            const res = await getNative().readFileBase64({ filePath: ARABIC_FONT_PATH });
            if (res && res.exists && res.base64) {
                customPdfVfs["Amiri-Regular.ttf"] = res.base64;
                customPdfFonts.Amiri = {
                    normal: "Amiri-Regular.ttf",
                    bold: "Amiri-Regular.ttf",
                    italics: "Amiri-Regular.ttf",
                    bolditalics: "Amiri-Regular.ttf"
                };
                amiriFontLoaded = true;
            }
        } catch (_) {}
    }

    async function generatePdfReport(results, columns, targetDir, fileName) {
    if (typeof pdfMake === "undefined") {
        return { success: false, error: "مكتبة pdfMake غير محملة." };
    }
    await ensureArabicPdfFont();

    const hasArabic = (s) => /[\u0600-\u06FF]/.test(s);
    const fixArabicPdf = (val, maxChars = 0) => {
        const s = String(val ?? "").trim();
        if (!s || !hasArabic(s)) return s;
        const lines = s.split(/\r?\n/);
        const out = [];
        for (const rawLine of lines) {
            const words = rawLine.trim().split(/\s+/).filter(Boolean);
            if (!words.length) continue;
            if (maxChars > 0 && rawLine.length > maxChars) {
                let cur = [];
                let curLen = 0;
                for (const w of words) {
                    if (cur.length && curLen + w.length + 1 > maxChars) {
                        out.push(cur.reverse().join(" "));
                        cur = [w];
                        curLen = w.length;
                    } else {
                        cur.push(w);
                        curLen += (curLen ? 1 : 0) + w.length;
                    }
                }
                if (cur.length) out.push(cur.reverse().join(" "));
            } else {
                out.push(words.reverse().join(" "));
            }
        }
        return out.join("\n");
    };

    const pdfCols = [...columns].reverse();

    const weights = pdfCols.map(c => {
        const name = String(c);
        if (name.includes("وصف")) return 3.2;
        if (name.includes("المستورد") || name.includes("المصفي") || name.includes("المثمن")) return 1.5;
        if (name.includes("تاريخ") || name.includes("البند") || name.includes("الماركة") || name.includes("رقم")) return 1.1;
        return 0.85;
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const colWidths = weights.map(w => ((w / totalWeight) * 100).toFixed(2) + "%");

    const body = [
        pdfCols.map(c => ({
            text: fixArabicPdf(c, 16),
            bold: true,
            color: "#FFFFFF",
            fillColor: "#0EA5E9",
            alignment: "center",
            margin: [2, 4, 2, 4]
        }))
    ];

    results.forEach((rawRow, idx) => {
        const pRow = processRowData(rawRow);
        const rowBg = idx % 2 === 0 ? "#FFFFFF" : "#F0F9FF";
        body.push(pdfCols.map(c => {
            const name = String(c);
            const v = pRow[c];
            const rawTxt = (v === null || v === undefined || INVALID_VALUES.has(String(v).trim())) ? "-" : String(v).trim();
            const isDesc = name.includes("وصف");
            const isName = name.includes("المستورد") || name.includes("المصفي") || name.includes("المثمن");
            const txt = fixArabicPdf(rawTxt, isDesc ? 34 : (isName ? 18 : 0));
            return {
                text: txt,
                alignment: isDesc ? "right" : "center",
                fillColor: rowBg,
                margin: [2, 3, 2, 3]
            };
        }));
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const docDef = {
        pageSize: "A4",
        pageOrientation: "landscape",
        pageMargins: [16, 18, 16, 18],
        defaultStyle: { font: amiriFontLoaded ? "Amiri" : "Roboto", fontSize: 7 },
        content: [
            {
                text: fixArabicPdf("تقرير الاستعلام والبحث الجمركي"),
                fontSize: 13,
                bold: true,
                color: "#0F2544",
                alignment: "center",
                margin: [0, 0, 0, 3]
            },
            {
                text: `${todayStr} : ${fixArabicPdf("تاريخ التصدير")}   |   ${results.length} : ${fixArabicPdf("عدد السجلات")}`,
                fontSize: 8,
                color: "#475569",
                alignment: "center",
                margin: [0, 0, 0, 8]
            },
            {
                table: {
                    headerRows: 1,
                    widths: colWidths,
                    body
                },
                layout: {
                    hLineWidth: () => 0.5,
                    vLineWidth: () => 0.5,
                    hLineColor: () => "#CBD5E1",
                    vLineColor: () => "#CBD5E1"
                }
            }
        ]
    };

    const base64 = await new Promise((resolve, reject) => {
            try {
                pdfMake.createPdf(docDef, null, customPdfFonts, customPdfVfs).getBase64(resolve);
            } catch (e) {
                reject(e);
            }
        });

        const finalName = fileName || `customs_report_${Math.floor(Date.now() / 1000)}.pdf`;
        const res = await getNative().writeFileBase64({
            dirPath: targetDir || resolveDynamicSaveDir(),
            fileName: finalName.endsWith(".pdf") ? finalName : finalName + ".pdf",
            base64
        });
        return { success: true, message: `تم إنشاء ملف PDF بنجاح في: ${res.filePath}` };
    }

    async function handleLocalApi(path, criteria) {
        await ensureDatabaseIndexes();

        if (path === '/api/rs_importers') {
            const rsCol = await getRsColumnName();
            return { success: true, items: await getUniqueColumnValues(rsCol, criteria.query || '') };
        }
        
        // === مسارات الاستيراد وإدارة السجلات ===
    if (path === '/api/import/columns') {
      try {
        const tbl = await getTableName();
        const info = await runSql(`PRAGMA table_info(${tbl})`, []);
        const rows = (info && info.rows) || [];
        const cols = rows.map(r => r.name).filter(c => c && c.toLowerCase() !== 'id');
        const maxRes = await runSql(`SELECT MAX(id) AS max_id, COUNT(*) AS total_count FROM ${tbl}`, []);
            const nativePlugin = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CustomsNative) || window.CustomsNative;
            if (nativePlugin && typeof nativePlugin.bulkInsert === 'function' && Array.isArray(preparedRows) && preparedRows.length > 0) {
              const dbPath = (typeof getDbPath === 'function' ? getDbPath() : '') || resolveDynamicDbPath();
              const colInfo = await runSql(`PRAGMA table_info(${tbl})`, []);
              const validCols = ((colInfo && colInfo.rows) || []).map(r => r.name).filter(n => n && n !== 'id');
              if (validCols.length > 0) {
                const colListSql = validCols.map(c => `"${String(c).replace(/"/g, '""')}"`).join(', ');
                const placeholders = validCols.map(() => '?').join(', ');
                const insertSql = `INSERT INTO ${tbl} (${colListSql}) VALUES (${placeholders})`;
                const chunkSize = 2000;
                let insertedTotal = 0;
                for (let i = 0; i < preparedRows.length; i += chunkSize) {
                  const slice = preparedRows.slice(i, i + chunkSize);
                  const batchRows = slice.map(row => validCols.map(col => {
                    const v = row[col];
                    return (v === undefined || v === null || v === '') ? null : String(v);
                  }));
                  const resBulk = await nativePlugin.bulkInsert({ dbPath, sql: insertSql, rows: batchRows });
                  insertedTotal += Number((resBulk && resBulk.inserted) || batchRows.length);
                }
                const afterRes = await runSql(`SELECT MAX(id) AS max_id, COUNT(*) AS total_count FROM ${tbl}`, []);
                const afterFirst = (afterRes && afterRes.rows && afterRes.rows[0]) || {};
                return {
                  success: true,
                  inserted: insertedTotal,
                  lastId: Number(afterFirst.max_id) || 0,
                  totalCount: Number(afterFirst.total_count) || 0
                };
              }
            }
        const first = (maxRes && maxRes.rows && maxRes.rows[0]) || {};
        return {
          success: true,
          columns: cols,
          lastId: Number(first.max_id) || 0,
          totalCount: Number(first.total_count) || 0
        };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    }

    if (path === '/api/import/last_id') {
      try {
        const tbl = await getTableName();
        const res = await runSql(`SELECT MAX(id) AS max_id, COUNT(*) AS total_count FROM ${tbl}`, []);
        const first = (res && res.rows && res.rows[0]) || {};
        return {
          success: true,
          lastId: Number(first.max_id) || 0,
          totalCount: Number(first.total_count) || 0
        };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    }

    if (path === '/api/import/execute') {
      try {
        const tbl = await getTableName();
        const rows = Array.isArray(criteria.rows) ? criteria.rows : [];
        const addCols = Array.isArray(criteria.addColumns) ? criteria.addColumns : [];
        if (!rows.length) return { success: false, error: 'لا توجد سجلات للاستيراد' };

        const info = await runSql(`PRAGMA table_info(${tbl})`, []);
        const existingCols = new Set(((info && info.rows) || []).map(r => r.name));

        for (const col of addCols) {
          if (col && !existingCols.has(col)) {
            const safeCol = String(col).replace(/"/g, '""');
            await runSql(`ALTER TABLE ${tbl} ADD COLUMN "${safeCol}" TEXT`, []);
            existingCols.add(col);
            cachedColumns = null;
          }
        }

        const maxRes = await runSql(`SELECT MAX(id) AS max_id FROM ${tbl}`, []);
        const first = (maxRes && maxRes.rows && maxRes.rows[0]) || {};
        let nextId = (Number(first.max_id) || 0) + 1;
        const startId = nextId;
        let importedCount = 0;

        for (const row of rows) {
          const keys = Object.keys(row).filter(k => k !== 'id' && existingCols.has(k));
          if (!keys.length) continue;
          const colsSql = ['"id"', ...keys.map(k => `"${String(k).replace(/"/g, '""')}"`)].join(', ');
          const placeholders = ['?', ...keys.map(() => '?')].join(', ');
          const vals = [nextId, ...keys.map(k => (row[k] === undefined || row[k] === '' ? null : String(row[k])))];
          await runSql(`INSERT INTO ${tbl} (${colsSql}) VALUES (${placeholders})`, vals);
          nextId++;
          importedCount++;
        }

        return { success: true, importedCount, startId, endId: nextId - 1 };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    }

    if (path === '/api/import/undo') {
      try {
        const tbl = await getTableName();
        const startId = Number(criteria.startId || 0);
        if (!startId) return { success: false, error: 'لا توجد عملية استيراد سابقة للتراجع عنها' };
        const cntRes = await runSql(`SELECT COUNT(*) AS cnt FROM ${tbl} WHERE id >= ?`, [startId]);
        const first = (cntRes && cntRes.rows && cntRes.rows[0]) || {};
        const deletedCount = Number(first.cnt) || 0;
        await runSql(`DELETE FROM ${tbl} WHERE id >= ?`, [startId]);
        return { success: true, deletedCount };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    }

    if (path === '/api/import/delete_range') {
      try {
        const tbl = await getTableName();
        const startId = Number(criteria.startId);
        const endId = Number(criteria.endId);
        if (!startId || !endId || startId > endId) {
          return { success: false, error: 'يرجى إدخال نطاق أرقام صحيح' };
        }
        const cntRes = await runSql(`SELECT COUNT(*) AS cnt FROM ${tbl} WHERE id BETWEEN ? AND ?`, [startId, endId]);
        const first = (cntRes && cntRes.rows && cntRes.rows[0]) || {};
        const deletedCount = Number(first.cnt) || 0;
        await runSql(`DELETE FROM ${tbl} WHERE id BETWEEN ? AND ?`, [startId, endId]);
        return { success: true, deletedCount };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    }
    // === نهاية مسارات الاستيراد ===

    if (path === '/api/appraisers') return { success: true, items: await getUniqueColumnValues("المصفي", criteria.query || '') };
        if (path === '/api/centers') return { success: true, items: await getUniqueColumnValues("المركز", criteria.query || '') };
        if (path === '/api/importers') {
            const q = criteria.query || '';
            return { success: true, items: q.length >= 3 ? await getUniqueColumnValues("المستورد", q) : [] };
        }
        if (path === '/api/origins_db') return { success: true, items: await getUniqueColumnValues("المنشأ", criteria.query || '') };
        if (path === '/api/db_columns') return { success: true, columns: await getExistingTableCols() };

        if (path === '/api/list_dirs') {
            const res = await getNative().listDirs({ path: criteria.path || '', defaultDir: resolveDynamicSaveDir() });
            return { success: true, ...res };
        }

        if (path === '/api/search') {
            let page = parseInt(criteria.page || 1, 10);
            const pageSize = 50;
            const totalRecords = await getTotalCount(criteria);
            const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
            page = Math.max(1, Math.min(page, totalPages));
            const rows = await fetchPageRecords(criteria, page, pageSize);
            return {
                results: rows.map(processRowData),
                total_records: totalRecords,
                total_pages: totalPages,
                current_page: page,
                columns: [
                    "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه",
                    "الماركة", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
                    "العملة", "المنشأ", "عدد الوحدات السعرية",
                    "الباركود", "ر.ص", "البند التعريفي",
                    "الوزن الصافي", "عدد الطرد", "الفئة", "المستورد", "المصفي", "المخلص"
                ]
            };
        }

        if (path === '/api/record_details') {
            const tableName = await getTableName();
            const res = await runSql(`SELECT * FROM ${tableName} WHERE id = ?`, [criteria.id]);
            if (res.rows && res.rows[0]) return { success: true, record: processRowData(res.rows[0]) };
            return { success: false, error: 'السجل غير موجود' };
        }

        if (path === '/api/stats') {
            return { success: true, stats: await computeStatistics(criteria) };
        }

        if (path === '/api/export_stats') {
            const st = await computeStatistics(criteria);
            if (!st.total_records) return { success: false, error: 'لا توجد نتائج مطابقة لتصدير إحصائياتها' };
            return await generateStatsExcel(st, criteria.target_dir, criteria.file_name);
        }

        if (path === '/api/export') {
            const rows = await fetchAllInBatches(criteria);
            if (!rows.length) return { success: false, error: 'لا توجد نتائج لتصديرها' };
            if ((criteria.type || 'excel') === 'excel') {
                return await generateExcelReport(rows, criteria.target_dir, criteria.file_name);
            }
            return await generatePdfReport(rows, EXPORT_COLUMNS_18, criteria.target_dir, criteria.file_name);
        }

        if (path === '/api/pivot_export') {
            const rows = await fetchAllInBatches(criteria);
            if (!rows.length) return { success: false, error: 'لا توجد نتائج مطابقة لتصديرها' };
            const tables = criteria.pivot_tables || [];
            if (!tables.length) return { success: false, error: 'لم يتم تحديد أي جدول محوري' };
            if ((criteria.type || 'excel') === 'pdf') {
                return await generatePdfReport(rows, tables[0].columns || EXPORT_COLUMNS_18, criteria.target_dir, criteria.file_name);
            }
            return await generatePivotExcelReport(rows, tables, criteria.target_dir, criteria.file_name);
        }

        return { success: false, error: 'مسار غير مدعوم: ' + path };
    }

    const originalFetch = window.fetch.bind(window);
    window.fetch = async function (input, init = {}) {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.startsWith('/api/')) {
            try {
                const body = init.body ? JSON.parse(init.body) : {};
                const data = await handleLocalApi(url, body);
                return new Response(JSON.stringify(data), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json; charset=utf-8' }
                });
            } catch (err) {
                return new Response(JSON.stringify({ success: false, error: err.message || String(err) }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json; charset=utf-8' }
                });
            }
        }
        return originalFetch(input, init);
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CustomsNative) {
            window.Capacitor.Plugins.CustomsNative.ensurePermissions().catch(() => {});
        }
    });
})();
