/* My Khata — independent activity log. Clearing this log never changes financial records. */
(function () {
  "use strict";
  const tracked = /^(transaction:|loan:|savings:|udhaar:|category:)/;
  function contextId() {
    try { const c = AppKhataContext && AppKhataContext.getContext(); return c && c.valid ? c.khataId : null; }
    catch (_) { return null; }
  }
  function repo(khataId) { return AppRepositories.forKhata("activityLogs", khataId); }
  function record(action, details) {
    const khataId = details && details.khataId || contextId();
    if (!khataId) return null;
    const r = repo(khataId);
    const safe = details || {};
    const enriched = enrich(action, safe);
    return r.insert({
      id: AppUtils.generateId("activity"), khataId,
      action: String(action || "activity"),
      category: String(enriched.category || inferCategory(action, enriched)).slice(0, 80),
      title: String(enriched.title || describe(action, enriched)).slice(0, 160),
      detail: String(enriched.detail || "").slice(0, 500),
      recordId: safe.recordId || safe.transactionId || safe.loanId || safe.goalId || safe.accountId || null,
      createdAt: new Date().toISOString(), date: String(safe.date || AppUtils.getToday())
    });
  }
  function enrich(action, d) {
    const out = Object.assign({}, d || {});
    try {
      if (out.categoryId && window.AppCategoryService) {
        const cat = AppCategoryService.getById(out.categoryId);
        if (cat) { out.category = cat.name; out.title = `${String(action).split(":").pop()} · ${cat.name}`; }
      }
      if (out.transactionId && window.AppTransactionService) {
        const tx = out.record || AppTransactionService.getById(out.transactionId);
        if (tx) {
          out.title = tx.title || out.title;
          out.category = out.category || (tx.categoryId && AppCategoryService && AppCategoryService.getById ? (AppCategoryService.getById(tx.categoryId)?.name) : null) || (tx.type === "income" ? "Income" : "Transactions");
          out.detail = `${tx.type} · Rs. ${(Number(tx.amountMinor || 0) / 100).toLocaleString("en-PK")} · ${tx.date || ""}`;
        }
      }
      if (out.loanId && window.AppLoanService) {
        const loan = AppLoanService.getById(out.loanId);
        if (loan) { out.title = `${String(action).includes("archived") ? "Person removed" : "Loan activity"} · ${loan.personName}`; out.category = "Loans"; out.detail = `Rs. ${(loan.amountMinor/100).toLocaleString("en-PK")} · ${loan.direction}`; }
      }
      if (out.goalId && window.AppSavingsService) {
        const goal = AppSavingsService.getById(out.goalId);
        if (goal) { out.title = `${String(action).includes("archived") ? "Goal removed" : "Savings activity"} · ${goal.name}`; out.category = "Savings"; }
      }
      if (out.accountId && window.AppUdhaarService) {
        const account = AppUdhaarService.getAccount(out.accountId);
        if (account) {
          out.category = account.type === "shop" ? "Shop Udhaar" : "Udhaar";
          if (out.entryId) {
            const entry = AppUdhaarService.getHistory(out.accountId).find(x => x.id === out.entryId);
            if (entry) { out.title = `${entry.type === "purchase" ? "Shop purchase" : "Shop payment"} · ${account.name}`; out.detail = `Rs. ${(entry.amountMinor/100).toLocaleString("en-PK")} · ${entry.date}`; }
          } else out.title = `${String(action).includes("archived") ? "Shop removed" : "Shop activity"} · ${account.name}`;
        }
      }
    } catch (_) { /* Keep the event payload if its source record is already removed. */ }
    return out;
  }
  function inferCategory(action, d) {
    const a = String(action || "");
    if (a.startsWith("transaction:")) return d.category || "Transactions";
    if (a.startsWith("loan:")) return "Loans";
    if (a.startsWith("savings:")) return "Savings";
    if (a.startsWith("udhaar:")) return "Shop Udhaar";
    if (a.startsWith("category:")) return "Categories";
    return "General";
  }
  function describe(action, d) {
    const a = String(action || "Activity").replace(/:/g, " ").replace(/-/g, " ");
    const who = d.personName || d.name || d.title || "";
    return `${a}${who ? " · " + who : ""}`;
  }
  function getAll(category) {
    const id = contextId(); if (!id) return [];
    return repo(id).findAll().filter(x => !category || category === "ALL" || x.category === category)
      .sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  function remove(id) { const khataId=contextId(); return khataId ? repo(khataId).remove(id) : false; }
  function clear(category) {
    const khataId=contextId(); if (!khataId) return 0;
    const r=repo(khataId), rows=r.findAll().filter(x => !category || category === "ALL" || x.category===category);
    let count=0; rows.forEach(x=>{if(r.remove(x.id))count++;}); return count;
  }
  window.AppActivityLog = Object.freeze({ record, getAll, remove, clear });
})();
