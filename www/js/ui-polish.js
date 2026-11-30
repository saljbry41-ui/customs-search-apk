function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatNum(num) {
  return Number(num || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function extractActiveFilters(criteria = {}) {
  const chips = [];
  if (!criteria || typeof criteria !== "object") return chips;

  if (criteria.description) {
    const parts = String(criteria.description).split("|||");
    const terms = (parts[0] || "").trim();
    const mode = parts[1] || "AND";
    const exc = (parts[2] || "").trim();
    if (terms) chips.push(`الوصف (${mode}): ${terms}`);
    if (exc) chips.push(`استبعاد: ${exc}`);
  }
  if (criteria.statement_no) chips.push(`رقم البيان: ${criteria.statement_no}`);
  if (criteria.barcode) chips.push(`الباركود: ${criteria.barcode}`);
  if (criteria.tariff) chips.push(`البند: ${criteria.tariff}`);
  if (criteria.brand) chips.push(`الماركة: ${criteria.brand}`);
  if (criteria.statement_year) chips.push(`السنة: ${criteria.statement_year}`);
  if (criteria.from_date) chips.push(`من تاريخ: ${criteria.from_date}`);
  if (criteria.to_date) chips.push(`إلى تاريخ: ${criteria.to_date}`);
  if (Array.isArray(criteria.chapter) && criteria.chapter.length) {
    chips.push(`الفصول: ${criteria.chapter.join(", ")}`);
  }
  if (Array.isArray(criteria.rs_importer) && criteria.rs_importer.length) {
    chips.push(`ر.ض: ${criteria.rs_importer.length} محدد`);
  }
  if (criteria.importer) chips.push(`المستورد: ${criteria.importer}`);
  if (criteria.appraiser) chips.push(`المثمن: ${criteria.appraiser}`);
  if (criteria.center) chips.push(`المركز: ${criteria.center}`);
  if (Array.isArray(criteria.origin) && criteria.origin.length) {
    chips.push(`المنشأ: ${criteria.origin.join(", ")}`);
  }
  return chips;
}

function renderActiveFiltersChips(containerEl, criteria = {}) {
  if (!containerEl) return;
  const chips = extractActiveFilters(criteria);
  if (chips.length === 0) {
    containerEl.innerHTML = `<span class="stats-filters-title">الفلاتر النشطة:</span><span class="filter-chip empty-chip">كافة السجلات (بدون فلاتر)</span>`;
    return;
  }
  const html = chips.map((c) => `<span class="filter-chip">${escapeHtml(c)}</span>`).join("");
  containerEl.innerHTML = `<span class="stats-filters-title">الفلاتر النشطة:</span>${html}`;
}

function buildFrequencyRowsHtml(items = [], emptyText = "لا توجد بيانات") {
  if (!Array.isArray(items) || items.length === 0) {
    return `<tr><td colspan="3" style="color:#64748B; padding: 10px;">${escapeHtml(emptyText)}</td></tr>`;
  }
  return items
    .map((it, idx) => {
      const pctVal = Math.max(0, Math.min(100, Number(it.pct || 0)));
      return `
        <tr>
          <td><strong>${idx + 1}</strong></td>
          <td style="text-align:right; font-weight:600;">${escapeHtml(it.value)}</td>
          <td class="progress-cell">
            <div class="progress-meta">
              <span>${formatNum(it.count)}</span>
              <span class="badge-pct">${pctVal}%</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" style="width:${pctVal}%;"></div>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function buildCurrencyRowsHtml(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return '<tr><td colspan="4" style="color:#64748B; padding: 10px;">لا توجد بيانات عملات</td></tr>';
  }
  return items
    .map((it) => {
      const pctVal = Math.max(0, Math.min(100, Number(it.pct || 0)));
      return `
        <tr>
          <td><strong>${escapeHtml(it.currency)}</strong></td>
          <td><strong>${formatNum(it.total_value)}</strong></td>
          <td>${formatNum(it.total_weight)}</td>
          <td class="progress-cell">
            <div class="progress-meta">
              <span>${formatNum(it.count)} سجل</span>
              <span class="badge-pct">${pctVal}%</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" style="width:${pctVal}%;"></div>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderStatisticsTabsHtml(st = {}) {
  const tabsNav = `
    <div class="stats-tabs">
      <button type="button" class="stats-tab-btn active" data-tab="statsTabSummary">ملخص ومؤشرات الأسعار</button>
      <button type="button" class="stats-tab-btn" data-tab="statsTabItems">الأصناف والماركات</button>
      <button type="button" class="stats-tab-btn" data-tab="statsTabEntities">المراكز والمنشأ والمستوردون</button>
    </div>
  `;

  const tab1Summary = `
    <div id="statsTabSummary" class="stats-tab-panel active">
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">إجمالي السجلات</div>
          <div class="kpi-value">${formatNum(st.total_records)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">البيانات الجمركية الفريدة</div>
          <div class="kpi-value">${formatNum(st.unique_statements)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">إجمالي الوزن الصافي</div>
          <div class="kpi-value">${formatNum(st.total_net_weight)}</div>
          <div class="kpi-sub">من ${formatNum(st.valid_weight_count)} سجل</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">متوسط سعر الطن</div>
          <div class="kpi-value">${formatNum(st.avg_ton_price)}</div>
          <div class="kpi-sub">من ${formatNum(st.valid_ton_count)} سجل</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">وسيط سعر الطن</div>
          <div class="kpi-value">${formatNum(st.median_ton_price)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">أدنى / أعلى سعر طن</div>
          <div class="kpi-value" style="font-size:0.9rem;">${formatNum(st.min_ton_price)} / ${formatNum(st.max_ton_price)}</div>
        </div>
      </div>

      <div class="stats-section-title">تجميع القيمة بالأجنبي والوزن الصافي حسب العملة</div>
      <div class="stats-table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:18%;">العملة</th>
              <th style="width:28%;">إجمالي القيمة بالأجنبي</th>
              <th style="width:24%;">إجمالي الوزن الصافي</th>
              <th style="width:30%;">عدد السجلات والنسبة</th>
            </tr>
          </thead>
          <tbody>${buildCurrencyRowsHtml(st.currency_breakdown)}</tbody>
        </table>
      </div>
    </div>
  `;

  const tab2Items = `
    <div id="statsTabItems" class="stats-tab-panel">
      <div class="stats-two-col">
        <div>
          <div class="stats-section-title">الأكثر تكراراً في وصف البضاعة</div>
          <div class="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:10%;">#</th>
                  <th>وصف البضاعة</th>
                  <th style="width:34%;">التكرار والنسبة</th>
                </tr>
              </thead>
              <tbody>${buildFrequencyRowsHtml(st.top_descriptions, "لا توجد بيانات وصف")}</tbody>
            </table>
          </div>
        </div>
        <div>
          <div class="stats-section-title">الأكثر تكراراً في الماركة</div>
          <div class="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:10%;">#</th>
                  <th>الماركة</th>
                  <th style="width:34%;">التكرار والنسبة</th>
                </tr>
              </thead>
              <tbody>${buildFrequencyRowsHtml(st.top_brands, "لا توجد بيانات ماركة")}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  const tab3Entities = `
    <div id="statsTabEntities" class="stats-tab-panel">
      <div class="stats-two-col">
        <div>
          <div class="stats-section-title">أبرز المراكز الجمركية</div>
          <div class="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:10%;">#</th>
                  <th>المركز الجمركي</th>
                  <th style="width:34%;">السجلات والنسبة</th>
                </tr>
              </thead>
              <tbody>${buildFrequencyRowsHtml(st.top_centers, "لا توجد مراكز جمركية")}</tbody>
            </table>
          </div>
        </div>
        <div>
          <div class="stats-section-title">أبرز بلدان المنشأ</div>
          <div class="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:10%;">#</th>
                  <th>بلد المنشأ</th>
                  <th style="width:34%;">السجلات والنسبة</th>
                </tr>
              </thead>
              <tbody>${buildFrequencyRowsHtml(st.top_origins, "لا توجد بلدان منشأ")}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="stats-section-title">أبرز المستوردين</div>
      <div class="stats-table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:8%;">#</th>
              <th>المستورد</th>
              <th style="width:32%;">السجلات والنسبة</th>
            </tr>
          </thead>
          <tbody>${buildFrequencyRowsHtml(st.top_importers, "لا توجد بيانات مستوردين")}</tbody>
        </table>
      </div>
    </div>
  `;

  return tabsNav + tab1Summary + tab2Items + tab3Entities;
}

function bindStatsTabs(containerEl) {
  if (!containerEl) return;
  const btns = containerEl.querySelectorAll(".stats-tab-btn");
  const panels = containerEl.querySelectorAll(".stats-tab-panel");
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.tab;
      btns.forEach((b) => b.classList.toggle("active", b === btn));
      panels.forEach((p) => p.classList.toggle("active", p.id === targetId));
    });
  });
}

function updatePaginationUI({ currentPage = 1, totalPages = 1 }) {
  const safeCurr = Math.max(1, Number(currentPage) || 1);
  const safeTotal = Math.max(1, Number(totalPages) || 1);

  const prevBtn = document.getElementById("prevPageBtn");
  const nextBtn = document.getElementById("nextPageBtn");
  const pageText = document.getElementById("pageIndicatorText");
  const jumpInput = document.getElementById("jumpPageInput");

  if (prevBtn) prevBtn.disabled = safeCurr <= 1;
  if (nextBtn) nextBtn.disabled = safeCurr >= safeTotal;
  if (pageText) pageText.innerText = `الصفحة ${safeCurr} من ${safeTotal}`;
  if (jumpInput) jumpInput.max = String(safeTotal);
}

function showToastMessage(message, durationMs = 3500) {
  const toast = document.getElementById("toastMsg");
  const toastText = document.getElementById("toastText");
  if (!toast) return;
  if (toastText) toastText.innerText = message;
  else toast.innerText = message;
  toast.style.display = "inline-flex";
  clearTimeout(window.__customsToastTimer);
  window.__customsToastTimer = setTimeout(() => {
    toast.style.display = "none";
  }, durationMs);
}

if (typeof window !== "undefined") {
  window.CustomsUIPolish = {
    escapeHtml,
    formatNum,
    extractActiveFilters,
    renderActiveFiltersChips,
    buildFrequencyRowsHtml,
    buildCurrencyRowsHtml,
    renderStatisticsTabsHtml,
    bindStatsTabs,
    updatePaginationUI,
    showToastMessage
  };
}
