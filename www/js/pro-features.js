
const DEFAULT_SAVE_DIR = ((window.CustomsTools && window.CustomsTools.getDbPath && window.CustomsTools.getDbPath()) ? String(window.CustomsTools.getDbPath()).replace(/\/[^\/]+$/, "") + "/تقارير نتايج البحث" : "/storage/emulated/0/تقارير نتايج البحث");

const DEFAULT_PIVOT_TABLES = [
  {
    id: 1,
    name: "الجدول رقم 1",
    enabled: true,
    columns: [
      "المركز", "رقم البيان", "تاريخ البيان", "وصف البضاعه", "الماركة",
      "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد", "القيمة بالاجنبي",
      "العملة", "المنشأ", "عدد الوحدات السعرية", "الباركود", "ر.ص",
      "البند التعريفي", "الوزن الصافي", "عدد الطرد", " الطرود",
      "الفئة", "المستورد", "المصفي", "المخلص"
    ]
  },
  {
    id: 2,
    name: "الجدول رقم 2",
    enabled: true,
    columns: [
      "وصف البضاعه", "سعر الطن", "سعر الوحدة السعرية", "سعر الطرد",
      "المنشأ", "الماركة", "الباركود", "رقم البيان", "تاريخ البيان", "المركز"
    ]
  },
  {
    id: 3,
    name: "الجدول رقم 3",
    enabled: true,
    columns: [
      "المصفي", "البند التعريفي", "عدد الطرد", "الفئة", "سعر الطن",
      "سعر الوحدة السعرية", "سعر الطرد", "المنشأ", "الماركة",
      "الباركود", "وصف البضاعه", "رقم البيان", "تاريخ البيان", "المركز"
    ]
  }
];

function cloneDefaultPivotTables() {
  return DEFAULT_PIVOT_TABLES.map((t) => ({
    ...t,
    columns: [...t.columns]
  }));
}

function buildFormattedStatsText(stats = {}, criteria = {}) {
  const filters = extractActiveFilters(criteria);
  const lines = [
    "=== ملخص وإحصائيات النتائج المطابقة ===",
    `الفلاتر النشطة: ${filters.length ? filters.join(" | ") : "كافة السجلات"}`,
    `إجمالي السجلات: ${formatNum(stats.total_records)}`,
    `البيانات الجمركية الفريدة: ${formatNum(stats.unique_statements)}`,
    `إجمالي الوزن الصافي: ${formatNum(stats.total_net_weight)}`,
    `سعر الطن -> المتوسط: ${formatNum(stats.avg_ton_price)} | الوسيط: ${formatNum(stats.median_ton_price)} | الأدنى: ${formatNum(stats.min_ton_price)} | الأعلى: ${formatNum(stats.max_ton_price)}`
  ];

  if (Array.isArray(stats.currency_breakdown) && stats.currency_breakdown.length > 0) {
    lines.push("", "--- التجميع حسب العملة ---");
    for (const c of stats.currency_breakdown) {
      lines.push(
        `${c.currency}: القيمة ${formatNum(c.total_value)} | الوزن ${formatNum(c.total_weight)} | السجلات ${formatNum(c.count)} (${c.pct}%)`
      );
    }
  }

  const appendTopSection = (title, list) => {
    if (!Array.isArray(list) || list.length === 0) return;
    lines.push("", `--- ${title} ---`);
    list.slice(0, 5).forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.value} (${formatNum(item.count)} - ${item.pct}%)`);
    });
  };

  appendTopSection("أبرز الأوصاف", stats.top_descriptions);
  appendTopSection("أبرز الماركات", stats.top_brands);
  appendTopSection("أبرز المراكز", stats.top_centers);
  appendTopSection("أبرز بلدان المنشأ", stats.top_origins);
  appendTopSection("أبرز المستوردين", stats.top_importers);

  return lines.join("\n");
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (_) {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

if (typeof window !== "undefined") {
  window.CustomsProFeatures = {
    DEFAULT_SAVE_DIR,
    DEFAULT_PIVOT_TABLES,
    cloneDefaultPivotTables,
    buildFormattedStatsText,
    copyTextToClipboard
  };
}
