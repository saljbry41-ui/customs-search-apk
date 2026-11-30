(function () {
  function hookRenderResults() {
    if (typeof window.renderResults !== "function" || window.renderResults.__bridged) return;
    const origRender = window.renderResults;
    const bridged = function (data) {
      if (data && Array.isArray(data.results) && window.CustomsEngine && typeof window.CustomsEngine.processRowData === "function") {
        data = {
          ...data,
          results: data.results.map((r) => window.CustomsEngine.processRowData(r))
        };
      }
      origRender(data);
      if (data && window.CustomsUIPolish && typeof window.CustomsUIPolish.updatePaginationUI === "function") {
        window.CustomsUIPolish.updatePaginationUI({
          currentPage: data.current_page || 1,
          totalPages: data.total_pages || 1
        });
      }
    };
    bridged.__bridged = true;
    window.renderResults = bridged;
  }

  function hookCopyStats() {
    if (typeof window.copyStatsSummary !== "function" || window.copyStatsSummary.__bridged) return;
    const origCopy = window.copyStatsSummary;
    const bridged = function () {
      if (
        window.lastStatsData &&
        window.CustomsProFeatures &&
        typeof window.CustomsProFeatures.buildFormattedStatsText === "function" &&
        typeof window.CustomsProFeatures.copyTextToClipboard === "function"
      ) {
        const text = window.CustomsProFeatures.buildFormattedStatsText(
          window.lastStatsData,
          window.lastStatsCriteria || {}
        );
        window.CustomsProFeatures.copyTextToClipboard(text).then((ok) => {
          if (window.CustomsUIPolish && typeof window.CustomsUIPolish.showToastMessage === "function") {
            window.CustomsUIPolish.showToastMessage(
              ok ? "تم نسخ الملخص الإحصائي بنجاح" : "تعذر النسخ التلقائي"
            );
          }
        });
        return;
      }
      origCopy();
    };
    bridged.__bridged = true;
    window.copyStatsSummary = bridged;
  }

  function initBridge() {
    hookRenderResults();
    hookCopyStats();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBridge);
  } else {
    initBridge();
  }
  setTimeout(initBridge, 300);
})();
