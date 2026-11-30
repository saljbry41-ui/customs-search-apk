(function () {
  const PIN_KEY = "customs_app_pin_v1";
  const FAV_KEY = "customs_saved_searches_v1";
  const DB_PATH = "/storage/emulated/0/Sakher2027/2027/costoms.db";

  function injectProStyles() {
    if (document.getElementById("proFeaturesStyles")) return;
    const s = document.createElement("style");
    s.id = "proFeaturesStyles";
    s.textContent = `
      .pro-header-btn {
        padding: 8px 12px !important;
        border-radius: 10px !important;
        border: none !important;
        background: #334155 !important;
        color: #fff !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        white-space: nowrap !important;
      }
      .pro-overlay {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(15,23,42,0.72);
        z-index: 10000;
        align-items: center;
        justify-content: center;
        padding: 14px;
        direction: rtl;
      }
      .pro-card {
        background: #fff;
        color: #0f172a;
        width: 100%;
        max-width: 460px;
        max-height: 88vh;
        overflow-y: auto;
        border-radius: 16px;
        padding: 16px;
        box-shadow: 0 14px 36px rgba(0,0,0,0.3);
      }
      .pro-tabs {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
        margin-bottom: 12px;
      }
      .pro-tab-btn {
        padding: 8px 4px;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        background: #f8fafc;
        color: #334155;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .pro-tab-btn.active {
        background: #2563eb;
        color: #fff;
        border-color: #2563eb;
      }
      .pro-chips-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 6px 0;
        direction: rtl;
      }
      .pro-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        background: #e0f2fe;
        color: #0369a1;
        font-size: 12px;
        font-weight: 700;
      }
      .pro-chip button {
        border: none;
        background: transparent;
        color: #dc2626;
        font-weight: 900;
        cursor: pointer;
        padding: 0 2px;
      }
      /* تثبيت شريط التنقل بين الصفحات أسفل الشاشة */
      #paginationControls, .pagination, .pagination-bar {
        position: sticky !important;
        bottom: 6px !important;
        z-index: 50 !important;
        background: rgba(255,255,255,0.95) !important;
        backdrop-filter: blur(6px);
        padding: 6px 10px !important;
        border-radius: 12px !important;
        box-shadow: 0 4px 14px rgba(0,0,0,0.12) !important;
      }
      body.dark #paginationControls, body.dark-mode #paginationControls,
      body.dark .pagination, body.dark-mode .pagination {
        background: rgba(15,23,42,0.95) !important;
      }
    `;
    document.head.appendChild(s);
  }

  // 1) شاشة قفل التطبيق برقم سري (PIN)
  function checkAppLock() {
    const savedPin = localStorage.getItem(PIN_KEY);
    if (!savedPin) return;
    const lock = document.createElement("div");
    lock.id = "proPinLockScreen";
    lock.style.cssText = "position:fixed;inset:0;background:#0f172a;color:#fff;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl;";
    lock.innerHTML = `
      <div style="background:#1e293b;padding:24px;border-radius:18px;width:100%;max-width:340px;text-align:center;box-shadow:0 12px 32px rgba(0,0,0,0.4);">
        <div style="font-size:36px;margin-bottom:8px;">🔒</div>
        <h3 style="margin:0 0 12px 0;">التطبيق محمي برقم سري</h3>
        <input id="proPinInput" type="password" inputmode="numeric" placeholder="أدخل الرقم السري"
          style="width:100%;padding:12px;border-radius:10px;border:1px solid #475569;background:#0f172a;color:#fff;text-align:center;font-size:18px;letter-spacing:4px;box-sizing:border-box;margin-bottom:12px;" />
        <div id="proPinErr" style="color:#f87171;font-size:13px;min-height:18px;margin-bottom:8px;"></div>
        <button id="proPinUnlockBtn" style="width:100%;padding:12px;border:none;border-radius:10px;background:#2563eb;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">فتح التطبيق</button>
      </div>
    `;
    document.body.appendChild(lock);
    const tryUnlock = () => {
      const val = document.getElementById("proPinInput").value.trim();
      if (val === savedPin) lock.remove();
      else document.getElementById("proPinErr").textContent = "الرقم السري غير صحيح";
    };
    document.getElementById("proPinUnlockBtn").onclick = tryUnlock;
    document.getElementById("proPinInput").onkeydown = (e) => { if (e.key === "Enter") tryUnlock(); };
  }

  // 2) نافذة فتح ومشاركة التقرير فور تصديره
  function showPostExportDialog(filePath) {
    let dlg = document.getElementById("proPostExportDlg");
    if (!dlg) {
      dlg = document.createElement("div");
      dlg.id = "proPostExportDlg";
      dlg.className = "pro-overlay";
      document.body.appendChild(dlg);
    }
    const name = filePath.split("/").pop();
    dlg.innerHTML = `
      <div class="pro-card" style="text-align:center;">
        <div style="font-size:34px;margin-bottom:6px;">✅</div>
        <h3 style="margin:0 0 8px 0;color:#16a34a;">تم حفظ التقرير بنجاح</h3>
        <div style="font-size:13px;color:#475569;word-break:break-all;margin-bottom:14px;">${name}</div>
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <button id="proOpenExpBtn" style="flex:1;padding:11px;border:none;border-radius:10px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer;">📂 فتح الملف</button>
          <button id="proShareExpBtn" style="flex:1;padding:11px;border:none;border-radius:10px;background:#059669;color:#fff;font-weight:700;cursor:pointer;">📤 مشاركة</button>
        </div>
        <button id="proCloseExpDlg" style="width:100%;padding:10px;border:none;border-radius:10px;background:#e2e8f0;color:#1e293b;font-weight:700;cursor:pointer;">إغلاق</button>
      </div>
    `;
    dlg.style.display = "flex";
    document.getElementById("proCloseExpDlg").onclick = () => { dlg.style.display = "none"; };
    document.getElementById("proOpenExpBtn").onclick = () => {
      if (window.AndroidSqliteBridge && window.AndroidSqliteBridge.openExternalFile) {
        window.AndroidSqliteBridge.openExternalFile(filePath);
      }
    };
    document.getElementById("proShareExpBtn").onclick = () => {
      if (window.AndroidSqliteBridge && window.AndroidSqliteBridge.shareExternalFile) {
        window.AndroidSqliteBridge.shareExternalFile(filePath);
      }
    };
  }

  function hookExportCompletion() {
    if (typeof window.saveBase64ToAndroidStorage === "function" && !window.__proExportHooked) {
      const orig = window.saveBase64ToAndroidStorage;
      window.saveBase64ToAndroidStorage = async function (...args) {
        const savedPath = await orig.apply(this, args);
        if (savedPath) showPostExportDialog(savedPath);
        return savedPath;
      };
      window.__proExportHooked = true;
    }
  }

  // 3) نافذة الأدوات الاحترافية (مقارنة التقييم + المفضلة + فحص القاعدة + القفل)
  function openProToolsModal() {
    let modal = document.getElementById("proToolsModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "proToolsModal";
      modal.className = "pro-overlay";
      modal.innerHTML = `
        <div class="pro-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;font-size:17px;">🛠️ الأدوات الاحترافية</h3>
            <button id="proToolsClose" style="border:none;background:#ef4444;color:#fff;border-radius:8px;padding:4px 10px;font-weight:700;cursor:pointer;">✕</button>
          </div>
          <div class="pro-tabs">
            <button class="pro-tab-btn active" data-tab="val">💰 التقييم</button>
            <button class="pro-tab-btn" data-tab="fav">⭐ المفضلة</button>
            <button class="pro-tab-btn" data-tab="db">🩺 القاعدة</button>
            <button class="pro-tab-btn" data-tab="pin">🔒 القفل</button>
          </div>
          <div id="proTabBody"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector("#proToolsClose").onclick = () => { modal.style.display = "none"; };
      modal.querySelectorAll(".pro-tab-btn").forEach(btn => {
        btn.onclick = () => {
          modal.querySelectorAll(".pro-tab-btn").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          renderProTab(btn.getAttribute("data-tab"));
        };
      });
    }
    modal.style.display = "flex";
    renderProTab("val");
  }

  async function renderProTab(tab) {
    const body = document.getElementById("proTabBody");
    if (!body) return;

    if (tab === "val") {
      body.innerHTML = `
        <p style="font-size:13px;color:#475569;margin-top:0;">تحليل أقل وأعلى ومتوسط القيمة للنتائج المطابقة لفلاتر البحث الحالية:</p>
        <button id="proRunValBtn" style="width:100%;padding:11px;border:none;border-radius:10px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer;margin-bottom:10px;">🔍 تحليل التقييم والأسعار الآن</button>
        <div id="proValResult" style="font-size:13px;"></div>
      `;
      document.getElementById("proRunValBtn").onclick = async () => {
        const resBox = document.getElementById("proValResult");
        resBox.innerHTML = "جاري الحساب...";
        try {
          const eng = window.dbEngine;
          const criteria = typeof window.getCriteria === "function" ? window.getCriteria() : {};
          const { conditions, params } = eng.buildConditions(criteria);
          const cols = Array.from(eng.existingCols || []);
          const valCol = cols.find(c => /قيمة|سعر|مبلغ|اجمالي|إجمالي|فوب|سيف/i.test(c));
          if (!valCol) { resBox.innerHTML = "لم يتم العثور على عمود قيمة رقمي في الجدول."; return; }
          let sql = `SELECT COUNT(*) AS cnt, MIN(CAST(REPLACE("${valCol}",',','') AS REAL)) AS mn, MAX(CAST(REPLACE("${valCol}",',','') AS REAL)) AS mx, AVG(CAST(REPLACE("${valCol}",',','') AS REAL)) AS av FROM "${eng.tableName}" WHERE "${valCol}" IS NOT NULL AND TRIM("${valCol}") != ''`;
          if (conditions.length) sql += " AND " + conditions.join(" AND ");
          const rows = await eng.execQuery(sql, params);
          const r = rows && rows[0] ? rows[0] : {};
          const fmt = n => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
          resBox.innerHTML = `
            <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;line-height:1.9;">
              <div><b>العمود المحلّل:</b> ${valCol}</div>
              <div><b>عدد السجلات:</b> ${fmt(r.cnt)}</div>
              <div style="color:#16a34a;"><b>أقل قيمة:</b> ${fmt(r.mn)}</div>
              <div style="color:#dc2626;"><b>أعلى قيمة:</b> ${fmt(r.mx)}</div>
              <div style="color:#2563eb;"><b>المتوسط:</b> ${fmt(r.av)}</div>
            </div>
          `;
        } catch (e) {
          resBox.innerHTML = `<span style="color:#dc2626;">خطأ: ${e.message}</span>`;
        }
      };
    }

    else if (tab === "fav") {
      const list = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      body.innerHTML = `
        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <input id="proFavName" placeholder="اسم البحث (مثال: واردات 2024)" style="flex:1;padding:9px;border:1px solid #cbd5e1;border-radius:8px;" />
          <button id="proSaveFavBtn" style="padding:9px 14px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer;">حفظ</button>
        </div>
        <div id="proFavList"></div>
      `;
      const drawFavs = () => {
        const items = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
        const box = document.getElementById("proFavList");
        if (!items.length) { box.innerHTML = `<div style="color:#64748b;font-size:13px;text-align:center;">لا توجد عمليات بحث محفوظة بعد.</div>`; return; }
        box.innerHTML = items.map((it, i) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:6px;">
            <span style="font-weight:700;font-size:13px;">⭐ ${it.name}</span>
            <div style="display:flex;gap:6px;">
              <button data-i="${i}" class="pro-load-fav" style="border:none;background:#2563eb;color:#fff;border-radius:6px;padding:5px 10px;font-size:12px;cursor:pointer;">تطبيق</button>
              <button data-i="${i}" class="pro-del-fav" style="border:none;background:#ef4444;color:#fff;border-radius:6px;padding:5px 8px;font-size:12px;cursor:pointer;">✕</button>
            </div>
          </div>
        `).join("");
        box.querySelectorAll(".pro-load-fav").forEach(b => {
          b.onclick = () => {
            const fav = items[Number(b.getAttribute("data-i"))];
            Object.entries(fav.inputs || {}).forEach(([id, val]) => {
              const el = document.getElementById(id);
              if (el) { el.value = val; el.dispatchEvent(new Event("input")); }
            });
            document.getElementById("proToolsModal").style.display = "none";
            updateFilterChips();
          };
        });
        box.querySelectorAll(".pro-del-fav").forEach(b => {
          b.onclick = () => {
            items.splice(Number(b.getAttribute("data-i")), 1);
            localStorage.setItem(FAV_KEY, JSON.stringify(items));
            drawFavs();
          };
        });
      };
      document.getElementById("proSaveFavBtn").onclick = () => {
        const name = document.getElementById("proFavName").value.trim();
        if (!name) return;
        const inputs = {};
        document.querySelectorAll("input[id]").forEach(el => {
          if (el.id && !el.id.startsWith("pro") && !el.id.startsWith("imp") && el.value) inputs[el.id] = el.value;
        });
        const items = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
        items.unshift({ name, inputs });
        localStorage.setItem(FAV_KEY, JSON.stringify(items));
        document.getElementById("proFavName").value = "";
        drawFavs();
      };
      drawFavs();
    }

    else if (tab === "db") {
      body.innerHTML = `<div id="proDbStats" style="font-size:13px;line-height:1.9;margin-bottom:10px;">جاري قراءة المعلومات...</div>
        <button id="proDbCheckBtn" style="width:100%;padding:10px;border:none;border-radius:10px;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;">🩺 فحص سلامة القاعدة (Quick Check)</button>
        <div id="proDbCheckRes" style="margin-top:8px;font-size:13px;font-weight:700;"></div>`;
      try {
        let sizeStr = "غير متاح", dateStr = "غير متاح";
        if (window.AndroidSqliteBridge && window.AndroidSqliteBridge.getDbFileInfo) {
          const info = JSON.parse(window.AndroidSqliteBridge.getDbFileInfo(DB_PATH));
          if (info && info.ok) {
            sizeStr = (info.sizeBytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
            dateStr = new Date(info.lastModified).toLocaleString("ar-EG");
          }
        }
        const rows = await window.dbEngine.execQuery(`SELECT COUNT(*) AS c FROM "${window.dbEngine.tableName}";`);
        const total = rows && rows[0] ? Number(rows[0].c).toLocaleString("en-US") : "0";
        document.getElementById("proDbStats").innerHTML = `
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:10px;">
            <div><b>المسار:</b> costoms.db</div>
            <div><b>حجم الملف:</b> ${sizeStr}</div>
            <div><b>إجمالي السجلات:</b> ${total}</div>
            <div><b>آخر تعديل:</b> ${dateStr}</div>
          </div>`;
      } catch (e) {
        document.getElementById("proDbStats").textContent = "خطأ: " + e.message;
      }
      document.getElementById("proDbCheckBtn").onclick = async () => {
        const out = document.getElementById("proDbCheckRes");
        out.textContent = "جاري فحص القاعدة...";
        try {
          const r = await window.dbEngine.execQuery("PRAGMA quick_check(1);");
          const val = r && r[0] ? Object.values(r[0])[0] : "ok";
          out.style.color = val === "ok" ? "#16a34a" : "#dc2626";
          out.textContent = val === "ok" ? "✅ قاعدة البيانات سليمة 100%" : "⚠️ نتيجة الفحص: " + val;
        } catch (e) {
          out.style.color = "#dc2626";
          out.textContent = "خطأ: " + e.message;
        }
      };
    }

    else if (tab === "pin") {
      const hasPin = !!localStorage.getItem(PIN_KEY);
      body.innerHTML = `
        <div style="font-size:13px;margin-bottom:10px;">الحالة الحالية: <b>${hasPin ? "🔒 القفل مفعّل" : "🔓 القفل غير مفعّل"}</b></div>
        <input id="proNewPin" type="password" inputmode="numeric" placeholder="أدخل رقماً سرياً جديداً (4 أرقام فأكثر)"
          style="width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;margin-bottom:8px;" />
        <div style="display:flex;gap:8px;">
          <button id="proSetPinBtn" style="flex:1;padding:10px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer;">تفعيل / تغيير</button>
          <button id="proDelPinBtn" style="flex:1;padding:10px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-weight:700;cursor:pointer;">إلغاء القفل</button>
        </div>
        <div id="proPinMsg" style="margin-top:8px;font-size:13px;font-weight:700;"></div>
      `;
      document.getElementById("proSetPinBtn").onclick = () => {
        const p = document.getElementById("proNewPin").value.trim();
        if (p.length < 4) { document.getElementById("proPinMsg").textContent = "أدخل 4 أرقام على الأقل"; return; }
        localStorage.setItem(PIN_KEY, p);
        document.getElementById("proPinMsg").style.color = "#16a34a";
        document.getElementById("proPinMsg").textContent = "✅ تم تفعيل القفل بنجاح";
      };
      document.getElementById("proDelPinBtn").onclick = () => {
        localStorage.removeItem(PIN_KEY);
        document.getElementById("proPinMsg").style.color = "#d97706";
        document.getElementById("proPinMsg").textContent = "🔓 تم إلغاء القفل";
      };
    }
  }

  // 4) شريط الفلاتر النشطة (Chips)
  function updateFilterChips() {
    let bar = document.getElementById("proFilterChipsBar");
    if (!bar) {
      const searchBtn = Array.from(document.querySelectorAll("button")).find(b => (b.textContent || "").includes("بحث شامل"));
      if (!searchBtn) return;
      bar = document.createElement("div");
      bar.id = "proFilterChipsBar";
      bar.className = "pro-chips-bar";
      searchBtn.parentElement.insertAdjacentElement("afterend", bar);
    }
    bar.innerHTML = "";
    document.querySelectorAll("input[id]").forEach(el => {
      if (!el.value || el.id.startsWith("pro") || el.id.startsWith("imp") || el.type === "file") return;
      const label = el.placeholder || el.id;
      const chip = document.createElement("span");
      chip.className = "pro-chip";
      chip.innerHTML = `<span>${label}: ${el.value}</span><button title="إزالة">×</button>`;
      chip.querySelector("button").onclick = () => {
        el.value = "";
        el.dispatchEvent(new Event("input"));
        updateFilterChips();
      };
      bar.appendChild(chip);
    });
  }

  // 5) إضافة زر "نسخ التفاصيل" تلقائياً داخل نافذة تفاصيل السجل
  function watchDetailsModalForCopy() {
    const obs = new MutationObserver(() => {
      const modal = document.getElementById("detailsModal") || document.querySelector(".modal[style*='flex'], .modal[style*='block']");
      if (!modal || modal.id === "proToolsModal" || modal.id === "importModal" || modal.id === "proPostExportDlg") return;
      if (modal.querySelector("#proCopyDetailsBtn")) return;
      const content = modal.querySelector(".modal-content, div");
      if (!content) return;
      const btn = document.createElement("button");
      btn.id = "proCopyDetailsBtn";
      btn.textContent = "📋 نسخ تفاصيل البيان";
      btn.style.cssText = "width:100%;margin-top:10px;padding:10px;border:none;border-radius:10px;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;";
      btn.onclick = () => {
        const text = content.innerText.replace("📋 نسخ تفاصيل البيان", "").trim();
        if (navigator.clipboard) navigator.clipboard.writeText(text);
        btn.textContent = "✅ تم النسخ إلى الحافظة";
        setTimeout(() => { btn.textContent = "📋 نسخ تفاصيل البيان"; }, 1800);
      };
      content.appendChild(btn);
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true });
  }

  function addProToolsHeaderButton() {
    const anchor = document.getElementById("uipHeaderImportBtn") ||
      Array.from(document.querySelectorAll("button")).find(b => (b.textContent || "").includes("الوضع الليلي"));
    if (!anchor || document.getElementById("proToolsHeaderBtn")) return;
    const btn = document.createElement("button");
    btn.id = "proToolsHeaderBtn";
    btn.className = "pro-header-btn";
    btn.textContent = "🛠️ أدوات";
    btn.onclick = openProToolsModal;
    anchor.insertAdjacentElement("afterend", btn);
  }

  window.addEventListener("DOMContentLoaded", () => {
    injectProStyles();
    checkAppLock();
    setTimeout(() => {
      addProToolsHeaderButton();
      hookExportCompletion();
      updateFilterChips();
      watchDetailsModalForCopy();
      document.addEventListener("input", updateFilterChips);
    }, 300);
  });
})();
