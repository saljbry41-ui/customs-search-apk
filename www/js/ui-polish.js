(function () {
  function injectStyles() {
    if (document.getElementById("uiPolishStyles")) return;
    const style = document.createElement("style");
    style.id = "uiPolishStyles";
    style.textContent = `
      .uip-header-import {
        padding: 8px 14px !important;
        border-radius: 10px !important;
        border: none !important;
        background: linear-gradient(135deg, #0ea5e9, #2563eb) !important;
        color: #fff !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        white-space: nowrap !important;
        box-shadow: 0 2px 8px rgba(37,99,235,0.25) !important;
      }
      .uip-adv-toggle {
        width: 100%;
        padding: 11px 14px;
        margin: 8px 0;
        border: 1px solid rgba(100,116,139,0.28);
        border-radius: 12px;
        background: rgba(148,163,184,0.12);
        color: inherit;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .uip-calm-filter {
        background: #f1f5f9 !important;
        color: #1e293b !important;
        border: 1px solid #cbd5e1 !important;
        box-shadow: none !important;
      }
      body.dark .uip-calm-filter,
      body.dark-mode .uip-calm-filter,
      [data-theme="dark"] .uip-calm-filter {
        background: #1e293b !important;
        color: #e2e8f0 !important;
        border: 1px solid #334155 !important;
      }
      .uip-action-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: 8px;
        width: 100%;
      }
      .uip-export-btn {
        padding: 12px;
        border: none;
        border-radius: 12px;
        background: linear-gradient(135deg, #059669, #10b981);
        color: #fff;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
      }
      .uip-export-menu {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.55);
        z-index: 9998;
        align-items: center;
        justify-content: center;
        padding: 16px;
        direction: rtl;
      }
      .uip-export-card {
        background: #fff;
        color: #0f172a;
        width: 100%;
        max-width: 340px;
        border-radius: 16px;
        padding: 16px;
        box-shadow: 0 12px 30px rgba(0,0,0,0.25);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .uip-export-card button {
        padding: 12px;
        border: none;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function findBtnByText(substr) {
    return Array.from(document.querySelectorAll("button")).find(
      b => (b.textContent || "").includes(substr)
    );
  }

  function moveImportToHeader() {
    const oldImpBtn = Array.from(document.querySelectorAll("button")).find(
      b => (b.getAttribute("onclick") || "").includes("openImportModal")
    );
    const darkBtn = findBtnByText("الوضع الليلي") || findBtnByText("الوضع النهاري");
    if (!darkBtn) return;

    if (oldImpBtn) oldImpBtn.style.display = "none";

    if (!document.getElementById("uipHeaderImportBtn")) {
      const newBtn = document.createElement("button");
      newBtn.id = "uipHeaderImportBtn";
      newBtn.className = "uip-header-import";
      newBtn.textContent = "📥 استيراد";
      newBtn.onclick = () => { if (typeof window.openImportModal === "function") window.openImportModal(); };
      darkBtn.parentElement.style.display = "flex";
      darkBtn.parentElement.style.alignItems = "center";
      darkBtn.parentElement.style.gap = "8px";
      darkBtn.insertAdjacentElement("afterend", newBtn);
    }
  }

  function setupCollapsibleFilters() {
    const filterLabels = [
      "اختيار الفصول", "اختيار ر.ض.للمستورد",
      "اختيار المستورد", "اختيار المثمن",
      "اختيار بلد المنشأ", "اختيار المركز الجمركي"
    ];
    const filterBtns = filterLabels.map(findBtnByText).filter(Boolean);
    if (!filterBtns.length) return;

    filterBtns.forEach(b => b.classList.add("uip-calm-filter"));

    const filterCard = filterBtns[0].closest("div[class*='card'], div[class*='grid'], section") || filterBtns[0].parentElement.parentElement;
    const dateBtn = findBtnByText("من تاريخ") || document.querySelector("input[type='date']");
    const dateCard = dateBtn ? (dateBtn.closest("div[class*='card'], div[class*='date'], section") || dateBtn.parentElement) : null;

    const targets = [];
    if (dateCard && dateCard !== filterCard) targets.push(dateCard);
    if (filterCard) targets.push(filterCard);
    if (!targets.length || document.getElementById("uipAdvToggleBtn")) return;

    const toggleBtn = document.createElement("button");
    toggleBtn.id = "uipAdvToggleBtn";
    toggleBtn.type = "button";
    toggleBtn.className = "uip-adv-toggle";
    let isOpen = false;

    function syncState() {
      targets.forEach(el => { el.style.display = isOpen ? "" : "none"; });
      toggleBtn.innerHTML = `<span>⚙️ فلاتر متقدمة (التاريخ، المستورد، المنشأ...)</span><span>${isOpen ? "▲ إخفاء" : "▼ إظهار"}</span>`;
    }

    toggleBtn.onclick = () => { isOpen = !isOpen; syncState(); };
    targets[0].insertAdjacentElement("beforebegin", toggleBtn);
    syncState();
  }

  function groupExportButtons() {
    const btnExcel = findBtnByText("تصدير Excel");
    const btnPivot = findBtnByText("محوري Excel");
    const btnPdf = findBtnByText("تصدير PDF");
    const btnStats = findBtnByText("إحصائيات النتائج");
    if (!btnExcel || !btnPdf || !btnStats || document.getElementById("uipExportTrigger")) return;

    [btnExcel, btnPivot, btnPdf].forEach(b => { if (b) b.style.display = "none"; });

    const row = document.createElement("div");
    row.className = "uip-action-row";

    const expTrigger = document.createElement("button");
    expTrigger.id = "uipExportTrigger";
    expTrigger.type = "button";
    expTrigger.className = "uip-export-btn";
    expTrigger.textContent = "📤 تصدير التقرير";

    const modal = document.createElement("div");
    modal.className = "uip-export-menu";
    modal.innerHTML = `
      <div class="uip-export-card">
        <div style="font-weight:700;font-size:16px;text-align:center;margin-bottom:4px;">اختر صيغة التصدير</div>
        <button id="uipDoExcel" style="background:#059669;color:#fff;">📗 تصدير Excel</button>
        <button id="uipDoPivot" style="background:#d97706;color:#fff;">📊 محوري Excel</button>
        <button id="uipDoPdf" style="background:#dc2626;color:#fff;">📕 تصدير PDF</button>
        <button id="uipCloseExp" style="background:#e2e8f0;color:#1e293b;">إغلاق</button>
      </div>
    `;
    document.body.appendChild(modal);

    expTrigger.onclick = () => { modal.style.display = "flex"; };
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
    modal.querySelector("#uipCloseExp").onclick = () => { modal.style.display = "none"; };
    modal.querySelector("#uipDoExcel").onclick = () => { modal.style.display = "none"; btnExcel.click(); };
    modal.querySelector("#uipDoPivot").onclick = () => { modal.style.display = "none"; if (btnPivot) btnPivot.click(); };
    modal.querySelector("#uipDoPdf").onclick = () => { modal.style.display = "none"; btnPdf.click(); };

    btnStats.parentElement.insertAdjacentElement("beforebegin", row);
    row.appendChild(expTrigger);
    row.appendChild(btnStats);
    btnStats.style.width = "100%";
    btnStats.style.margin = "0";
  }

  function formatStatusNumbers() {
    const observer = new MutationObserver(() => {
      document.querySelectorAll("div, span, p").forEach(el => {
        if (el.children.length === 0 && el.textContent && el.textContent.includes("تم العثور على:")) {
          const formatted = el.textContent.replace(/\b(\d{4,})\b/g, m => Number(m).toLocaleString("en-US"));
          if (formatted !== el.textContent) el.textContent = formatted;
        }
      });
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  window.addEventListener("DOMContentLoaded", () => {
    injectStyles();
    moveImportToHeader();
    setupCollapsibleFilters();
    groupExportButtons();
    formatStatusNumbers();
  });
})();

// === تنظيم الرأس (صف العنوان + صف الأزرار الثلاثة) + زر العودة للأعلى ===
(function enhanceHeaderAndNav() {
  const NEW_TITLE = "النظام البحث بالمراجع الجمركية";

  function addLayoutStyles() {
    if (document.getElementById("uipHeaderLayoutV2")) return;
    const st = document.createElement("style");
    st.id = "uipHeaderLayoutV2";
    st.textContent = `
      .uip-header-v2 {
        display: flex !important;
        flex-direction: column !important;
        gap: 10px !important;
        padding: 12px 14px !important;
        border-radius: 14px !important;
        margin-bottom: 10px !important;
        direction: rtl !important;
      }
      .uip-title-row {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 3px;
      }
      .uip-main-title {
        font-size: 17px;
        font-weight: 800;
        line-height: 1.4;
        margin: 0;
      }
      .uip-sub-badge {
        font-size: 11px;
        font-weight: 600;
        opacity: 0.72;
      }
      .uip-controls-row {
        display: grid !important;
        grid-template-columns: repeat(3, 1fr) !important;
        gap: 8px !important;
        width: 100% !important;
      }
      .uip-controls-row button {
        width: 100% !important;
        margin: 0 !important;
        padding: 9px 6px !important;
        border-radius: 10px !important;
        font-size: 12.5px !important;
        font-weight: 700 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 4px !important;
        white-space: nowrap !important;
      }
      #uipScrollTopBtn {
        position: fixed;
        left: 16px;
        bottom: 68px;
        width: 42px;
        height: 42px;
        border-radius: 50%;
        border: none;
        background: #2563eb;
        color: #fff;
        font-size: 18px;
        font-weight: 900;
        box-shadow: 0 4px 14px rgba(37,99,235,0.4);
        cursor: pointer;
        z-index: 9000;
        display: none;
        align-items: center;
        justify-content: center;
      }
    `;
    document.head.appendChild(st);
  }

  function applyHeaderV2() {
    document.title = NEW_TITLE;
    const darkBtn = Array.from(document.querySelectorAll("button")).find(
      b => (b.textContent || "").includes("الوضع الليلي") || (b.textContent || "").includes("الوضع النهاري")
    );
    const impBtn = document.getElementById("uipHeaderImportBtn");
    const toolsBtn = document.getElementById("proToolsHeaderBtn");
    if (!darkBtn) return;

    const headerEl = darkBtn.closest("header, .header, .top-bar, .navbar") || darkBtn.parentElement.parentElement || darkBtn.parentElement;
    if (!headerEl || headerEl.dataset.v2Applied === "1") return;
    headerEl.dataset.v2Applied = "1";
    headerEl.classList.add("uip-header-v2");

    // إخفاء العنوان القديم واستبداله بصف العنوان الجديد
    Array.from(headerEl.children).forEach(ch => {
      if (!ch.contains(darkBtn)) ch.style.display = "none";
    });

    const titleRow = document.createElement("div");
    titleRow.className = "uip-title-row";
    titleRow.innerHTML = `
      <h1 class="uip-main-title">🛡️ ${NEW_TITLE}</h1>
`;

    const controlsRow = document.createElement("div");
    controlsRow.className = "uip-controls-row";

    if (toolsBtn) controlsRow.appendChild(toolsBtn);
    if (impBtn) controlsRow.appendChild(impBtn);
    controlsRow.appendChild(darkBtn);

    headerEl.prepend(controlsRow);
    headerEl.prepend(titleRow);

    // إخفاء أي عنصر قديم يحتوي على "النظام للبحث"
    document.querySelectorAll("header *, .header *, .top-bar *, .navbar *, h1, h2, div, span").forEach(el => {
      if (el.classList && (el.classList.contains("uip-main-title") || el.classList.contains("uip-title-row") || el.classList.contains("uip-header-v2"))) return;
      const t = (el.textContent || "").trim();
      if ((t === "النظام للبحث-apk" || t === "النظام للبحث - apk") && el.children.length <= 2) {
        const box = el.closest("div, header") || el;
        if (!box.classList.contains("uip-header-v2") && !box.querySelector(".uip-controls-row")) {
          box.style.display = "none";
        } else {
          el.style.display = "none";
        }
      }
    });

  }

  function setupScrollTop() {
    if (document.getElementById("uipScrollTopBtn")) return;
    const btn = document.createElement("button");
    btn.id = "uipScrollTopBtn";
    btn.title = "العودة للأعلى";
    btn.textContent = "↑";
    btn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
    document.body.appendChild(btn);
    window.addEventListener("scroll", () => {
      btn.style.display = window.scrollY > 280 ? "flex" : "none";
    }, { passive: true });
  }

  window.addEventListener("DOMContentLoaded", () => {
    addLayoutStyles();
    setupScrollTop();
    // ننتظر 450ms لضمان جاهزية زر الأدوات وزر الاستيراد قبل ترتيبهما في الصف
    setTimeout(applyHeaderV2, 450);
  });
})();
