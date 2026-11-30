(function () {
  let parsedRows = [];
  let parsedCols = [];
  let lastImportedCount = 0;
  let lastStartId = 0;
  let columnDecisions = {};

  function validateDateText(val) {
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    if (!s || ["None", "nan", "NULL", "null", ""].includes(s)) return null;
    let m;
    if ((m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/))) {
      return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    }
    if ((m = s.match(/^(\d{1,2})[-/\s](\d{1,2})[-/\s](\d{4})$/))) {
      return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
    if ((m = s.match(/^(\d{8})$/))) {
      const yFirst = parseInt(s.slice(0, 4), 10) > 1900;
      return yFirst
        ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
        : `${s.slice(4, 8)}-${s.slice(2, 4)}-${s.slice(0, 2)}`;
    }
    return s;
  }

  function setStatus(msg, color = "#1e293b") {
    const el = document.getElementById("impStatusText");
    if (el) { el.textContent = msg; el.style.color = color; }
  }

  function setProgress(pct) {
    const bar = document.getElementById("impProgressBar");
    const wrap = document.getElementById("impProgressWrap");
    if (wrap) wrap.style.display = pct > 0 ? "block" : "none";
    if (bar) bar.style.width = Math.min(100, Math.max(0, pct)) + "%";
  }

  function injectModal() {
    if (document.getElementById("importModal")) return;
    const modal = document.createElement("div");
    modal.id = "importModal";
    modal.style.cssText =
      "display:none;position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;align-items:center;justify-content:center;padding:12px;direction:rtl;";
    modal.innerHTML = `
      <div style="background:#fff;color:#111;width:100%;max-width:520px;max-height:90vh;overflow-y:auto;border-radius:14px;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,0.3);font-family:inherit;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">
          <h3 style="margin:0;font-size:18px;color:#0f172a;">📥 استيراد البيانات إلى قاعدة البيانات</h3>
          <button id="impCloseBtn" style="border:none;background:#ef4444;color:#fff;border-radius:8px;padding:4px 10px;font-size:16px;cursor:pointer;">✕</button>
        </div>

        <div style="font-size:12px;color:#475569;margin-bottom:10px;">
          الصيغ المدعومة: CSV, Excel (.xlsx, .xls), JSON, XML
        </div>

        <input type="file" id="impFileInput" accept=".csv,.xlsx,.xls,.json,.xml"
          style="width:100%;padding:10px;border:1px dashed #3b82f6;border-radius:10px;margin-bottom:10px;box-sizing:border-box;" />

        <div id="impProgressWrap" style="display:none;background:#e2e8f0;border-radius:8px;height:12px;overflow:hidden;margin-bottom:8px;">
          <div id="impProgressBar" style="background:#10b981;height:100%;width:0%;transition:width 0.2s;"></div>
        </div>

        <div id="impStatusText" style="font-size:13px;font-weight:600;min-height:20px;margin-bottom:10px;"></div>

        <div id="impColumnMappingBox" style="display:none;border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin-bottom:10px;background:#f8fafc;">
          <div style="font-weight:700;margin-bottom:8px;color:#0f172a;">⚙️ أعمدة جديدة مكتشفة — اختر إجراءً لكل عمود:</div>
          <div id="impColumnRows"></div>
        </div>

        <button id="impStartBtn" style="width:100%;padding:11px;border:none;border-radius:10px;background:#16a34a;color:#fff;font-size:15px;font-weight:700;margin-bottom:10px;cursor:pointer;">
          ⚡ بدء الاستيراد
        </button>

        <button id="impUndoBtn" style="width:100%;padding:10px;border:none;border-radius:10px;background:#d97706;color:#fff;font-size:14px;font-weight:700;margin-bottom:12px;cursor:pointer;">
          ↩️ تراجع عن آخر استيراد
        </button>

        <div style="border-top:1px solid #e2e8f0;padding-top:10px;">
          <div style="font-weight:700;font-size:13px;margin-bottom:6px;color:#334155;">إدارة السجلات (عرض آخر ID / حذف نطاق):</div>
          <div style="display:flex;gap:8px;margin-bottom:8px;">
            <input id="impStartId" type="number" placeholder="بداية النطاق (ID)" style="flex:1;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
            <input id="impEndId" type="number" placeholder="نهاية النطاق (ID)" style="flex:1;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
          </div>
          <div style="display:flex;gap:8px;">
            <button id="impLastIdBtn" style="flex:1;padding:9px;border:none;border-radius:8px;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;">📋 عرض آخر سجل</button>
            <button id="impDeleteBtn" style="flex:1;padding:9px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-weight:700;cursor:pointer;">🗑️ حذف النطاق</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById("impCloseBtn").onclick = () => { modal.style.display = "none"; };
    document.getElementById("impFileInput").onchange = handleFileSelect;
    document.getElementById("impStartBtn").onclick = runImport;
    document.getElementById("impUndoBtn").onclick = undoLastImport;
    document.getElementById("impLastIdBtn").onclick = showLastRecordId;
    document.getElementById("impDeleteBtn").onclick = deleteRangeRecords;
  }

  async function handleFileSelect(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    parsedRows = [];
    parsedCols = [];
    columnDecisions = {};
    document.getElementById("impColumnMappingBox").style.display = "none";
    setStatus("جاري قراءة الملف...", "#0284c7");
    setProgress(20);

    try {
      const ext = file.name.split(".").pop().toLowerCase();
      if (["xlsx", "xls", "csv"].includes(ext)) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        parsedRows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: false });
      } else if (ext === "json") {
        const text = await file.text();
        const data = JSON.parse(text);
        if (Array.isArray(data)) parsedRows = data;
        else if (data && typeof data === "object") {
          const arrKey = Object.keys(data).find(k => Array.isArray(data[k]));
          parsedRows = arrKey ? data[arrKey] : [data];
        }
      } else if (ext === "xml") {
        const text = await file.text();
        const doc = new DOMParser().parseFromString(text, "text/xml");
        const items = Array.from(doc.documentElement.children);
        parsedRows = items.map(item => {
          const obj = {};
          Array.from(item.children).forEach(ch => { obj[ch.tagName] = ch.textContent; });
          return obj;
        });
      } else {
        throw new Error("صيغة الملف غير مدعومة");
      }

      if (!parsedRows.length) throw new Error("الملف فارغ أو لا يحتوي على صفوف");

      const colSet = new Set();
      parsedRows.forEach(r => Object.keys(r).forEach(k => {
        if (k && k.trim() && k.trim().toLowerCase() !== "id") colSet.add(k.trim());
      }));
      parsedCols = Array.from(colSet);

      // التحقق من الأعمدة الجديدة مقارنة بقاعدة البيانات
      await window.dbEngine.detectTableAndColumns();
      const existing = Array.from(window.dbEngine.existingCols).filter(c => c !== "id");
      const newCols = parsedCols.filter(c => !existing.includes(c));

      if (newCols.length > 0) {
        renderColumnMapping(newCols, existing);
        setStatus(`تمت قراءة ${parsedRows.length} صف. يرجى تحديد إجراء للأعمدة الجديدة (${newCols.length}).`, "#d97706");
      } else {
        setStatus(`✅ جاهز للاستيراد: ${parsedRows.length} صف (${parsedCols.length} عمود مطابق).`, "#16a34a");
      }
      setProgress(100);
    } catch (err) {
      setStatus("❌ خطأ في قراءة الملف: " + err.message, "#dc2626");
      setProgress(0);
    }
  }

  function renderColumnMapping(newCols, existingCols) {
    const box = document.getElementById("impColumnMappingBox");
    const container = document.getElementById("impColumnRows");
    container.innerHTML = "";
    const optsHtml = existingCols.map(c => `<option value="${c.replace(/"/g, "&quot;")}">${c}</option>`).join("");

    newCols.forEach(col => {
      columnDecisions[col] = { action: "add", target: "" };
      const row = document.createElement("div");
      row.style.cssText = "border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin-bottom:8px;background:#fff;";
      row.innerHTML = `
        <div style="font-weight:700;font-size:13px;margin-bottom:6px;color:#1e40af;">${col}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <select data-col="${col.replace(/"/g, "&quot;")}" class="imp-act" style="flex:1;padding:6px;border-radius:6px;border:1px solid #94a3b8;">
            <option value="add">➕ إضافة كعمود جديد</option>
            <option value="skip">❌ تخطي العمود</option>
            <option value="map">🔄 تعيين لعمود موجود</option>
          </select>
          <select data-col="${col.replace(/"/g, "&quot;")}" class="imp-map" style="display:none;flex:1;padding:6px;border-radius:6px;border:1px solid #94a3b8;">
            ${optsHtml}
          </select>
        </div>
      `;
      container.appendChild(row);
    });

    container.querySelectorAll(".imp-act").forEach(sel => {
      sel.onchange = () => {
        const col = sel.getAttribute("data-col");
        const mapSel = sel.parentElement.querySelector(".imp-map");
        columnDecisions[col].action = sel.value;
        if (sel.value === "map") {
          mapSel.style.display = "block";
          columnDecisions[col].target = mapSel.value;
        } else {
          mapSel.style.display = "none";
          columnDecisions[col].target = "";
        }
      };
    });
    container.querySelectorAll(".imp-map").forEach(sel => {
      sel.onchange = () => {
        columnDecisions[sel.getAttribute("data-col")].target = sel.value;
      };
    });

    box.style.display = "block";
  }

  async function runImport() {
    if (!parsedRows.length) return setStatus("اختر ملفاً صالحاً أولاً", "#dc2626");
    if (!window.AndroidSqliteBridge || typeof window.AndroidSqliteBridge.bulkInsert !== "function") {
      return setStatus("❌ جسر الإدراج السريع غير متوفر في هذه النسخة", "#dc2626");
    }

    try {
      setStatus("جاري تجهيز الأعمدة والبيانات...", "#0284c7");
      setProgress(5);
      const table = window.dbEngine.tableName || "users";

      // 1) إضافة الأعمدة الجديدة المختارة
      for (const [col, dec] of Object.entries(columnDecisions)) {
        if (dec.action === "add") {
          await window.dbEngine.execStatement(`ALTER TABLE "${table}" ADD COLUMN "${col}" TEXT;`);
        }
      }

      // 2) تحديد قائمة الأعمدة النهائية
      const finalColsSet = new Set();
      const colMap = {};
      parsedCols.forEach(c => {
        const dec = columnDecisions[c];
        if (!dec || dec.action === "add") { colMap[c] = c; finalColsSet.add(c); }
        else if (dec.action === "map" && dec.target) { colMap[c] = dec.target; finalColsSet.add(dec.target); }
      });
      const finalCols = Array.from(finalColsSet);
      if (!finalCols.length) throw new Error("لم يتم تحديد أي أعمدة للاستيراد");

      // حفظ آخر ID قبل الإدراج لدعم التراجع
      const maxRes = await window.dbEngine.execQuery(`SELECT MAX(id) AS m FROM "${table}";`);
      lastStartId = maxRes && maxRes[0] && maxRes[0].m ? Number(maxRes[0].m) : 0;

      // 3) الإدراج على دفعات (500 صف لكل دفعة)
      const CHUNK = 500;
      let totalInserted = 0;
      const dateCols = new Set(["تاريخ البيان", "تاريخ الايصال"]);

      for (let i = 0; i < parsedRows.length; i += CHUNK) {
        const slice = parsedRows.slice(i, i + CHUNK);
        const batchValues = slice.map(rawRow => {
          const mappedObj = {};
          for (const [origKey, targetCol] of Object.entries(colMap)) {
            let val = rawRow[origKey];
            if (val !== null && val !== undefined) {
              val = String(val).trim();
              if (["", "NULL", "null", "None", "none", "nan"].includes(val)) val = null;
              else if (dateCols.has(targetCol)) val = validateDateText(val);
            } else {
              val = null;
            }
            if (mappedObj[targetCol] === undefined || mappedObj[targetCol] === null) {
              mappedObj[targetCol] = val;
            }
          }
          return finalCols.map(fc => (mappedObj[fc] === undefined ? null : mappedObj[fc]));
        });

        const rawResp = window.AndroidSqliteBridge.bulkInsert(
          table,
          JSON.stringify(finalCols),
          JSON.stringify(batchValues)
        );
        const resp = typeof rawResp === "string" ? JSON.parse(rawResp) : rawResp;
        if (!resp || !resp.ok) throw new Error((resp && resp.error) || "فشل إدراج الدفعة");
        totalInserted += Number(resp.inserted || batchValues.length);
        setProgress(Math.round(((i + slice.length) / parsedRows.length) * 100));
        setStatus(`جاري الاستيراد... (${totalInserted} / ${parsedRows.length})`, "#0284c7");
        await new Promise(r => setTimeout(r, 10));
      }

      lastImportedCount = totalInserted;
      await window.dbEngine.detectTableAndColumns();
      setStatus(`✅ تم استيراد ${totalInserted} سجل بنجاح!`, "#16a34a");
    } catch (err) {
      setStatus("❌ خطأ أثناء الاستيراد: " + err.message, "#dc2626");
    }
  }

  async function undoLastImport() {
    if (!lastImportedCount) return setStatus("لا توجد عملية استيراد حديثة للتراجع عنها", "#d97706");
    try {
      const table = window.dbEngine.tableName || "users";
      await window.dbEngine.execStatement(`DELETE FROM "${table}" WHERE id > ${lastStartId};`);
      const removed = lastImportedCount;
      lastImportedCount = 0;
      setStatus(`✅ تم التراجع وحذف ${removed} سجل بنجاح`, "#16a34a");
    } catch (err) {
      setStatus("❌ فشل التراجع: " + err.message, "#dc2626");
    }
  }

  async function showLastRecordId() {
    try {
      const table = window.dbEngine.tableName || "users";
      const rows = await window.dbEngine.execQuery(`SELECT MAX(id) AS m FROM "${table}";`);
      const maxId = rows && rows[0] && rows[0].m ? rows[0].m : 0;
      document.getElementById("impEndId").value = maxId;
      setStatus(`📋 آخر رقم سجل (ID) في القاعدة هو: ${maxId}`, "#0284c7");
    } catch (err) {
      setStatus("❌ خطأ: " + err.message, "#dc2626");
    }
  }

  async function deleteRangeRecords() {
    const s = parseInt(document.getElementById("impStartId").value, 10);
    const e = parseInt(document.getElementById("impEndId").value, 10);
    if (!Number.isFinite(s) || !Number.isFinite(e) || s > e) {
      return setStatus("أدخل نطاق ID صحيح (بداية ونهاية)", "#dc2626");
    }
    if (!confirm(`هل أنت متأكد من حذف السجلات من ID ${s} إلى ${e}؟`)) return;
    try {
      const table = window.dbEngine.tableName || "users";
      await window.dbEngine.execStatement(`DELETE FROM "${table}" WHERE id BETWEEN ${s} AND ${e};`);
      setStatus(`✅ تم حذف السجلات من ${s} إلى ${e} بنجاح`, "#16a34a");
    } catch (err) {
      setStatus("❌ فشل الحذف: " + err.message, "#dc2626");
    }
  }

  window.openImportModal = function () {
    injectModal();
    document.getElementById("importModal").style.display = "flex";
  };
})();
