const AppUI = (() => {
  const CAT_ICONS = {
    Food: "🍽️",
    Travel: "🚕",
    Bills: "⚡",
    Shopping: "🛍️",
    Business: "💼",
    Income: "💰",
    Other: "📦"
  };

  function getIcon(category) {
    return CAT_ICONS[category] || "🏷️";
  }

  function formatRs(val) {
    const num = Number(val) || 0;
    return `Rs. ${num.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
  }

  function getTodayISO() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now - offset).toISOString().split("T")[0];
  }

  function populateCategorySelects(categories, historyFilterSelect, formCategorySelect) {
    const currentFilter = historyFilterSelect ? (historyFilterSelect.value || "ALL") : "ALL";
    const currentFormVal = formCategorySelect ? formCategorySelect.value : "";

    if (historyFilterSelect) historyFilterSelect.innerHTML = `<option value="ALL">All Categories</option>`;
    if (formCategorySelect) formCategorySelect.innerHTML = "";

    categories.forEach((cat) => {
      if (historyFilterSelect) {
        const optFilter = document.createElement("option");
        optFilter.value = cat;
        optFilter.textContent = cat;
        historyFilterSelect.appendChild(optFilter);
      }
      if (formCategorySelect) {
        const optForm = document.createElement("option");
        optForm.value = cat;
        optForm.textContent = cat;
        formCategorySelect.appendChild(optForm);
      }
    });

    if (historyFilterSelect) historyFilterSelect.value = categories.includes(currentFilter) || currentFilter === "ALL" ? currentFilter : "ALL";
    if (formCategorySelect && categories.includes(currentFormVal)) formCategorySelect.value = currentFormVal;
  }

  function renderQuickCategories(container, categories, onQuickSelect, records = [], activeCategory = null, onAdd = () => {}, onEdit = () => {}, onDelete = () => {}) {
    if (!container) return;
    container.innerHTML = "";
    categories.filter(c => c !== "Income").forEach(cat => {
      const wrap = document.createElement("section");
      wrap.className = `category-hub-item${activeCategory === cat ? " is-expanded" : ""}`;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "category-hub-card category-hub-simple";
      card.setAttribute("aria-expanded", activeCategory === cat ? "true" : "false");
      card.setAttribute("aria-label", `${cat} category details`);
      const icon = document.createElement("span");
      icon.className = "category-hub-icon";
      icon.textContent = getIcon(cat);
      const name = document.createElement("span");
      name.className = "category-hub-name";
      name.textContent = cat;
      card.append(icon, name);
      card.addEventListener("click", () => onQuickSelect(cat));
      wrap.appendChild(card);

      if (activeCategory === cat) {
        const detail = document.createElement("div");
        detail.className = "category-inline-detail";
        renderCategoryDetail(detail, cat, records, () => onAdd(cat), onEdit, onDelete, () => onQuickSelect(cat));
        wrap.appendChild(detail);
      }
      container.appendChild(wrap);
    });
  }

  function renderIncomeEditor(panel, records, onEdit, onDelete) {
    if (!panel) return;
    const incomes = records.filter(x => x.type === "income" && !x.linked).sort((a,b) => String(b.date).localeCompare(String(a.date)));
    panel.innerHTML = "";
    const heading = document.createElement("div");
    heading.className = "hero-income-editor-head";
    const title = document.createElement("strong");
    title.textContent = "Income records";
    const close = document.createElement("button");
    close.type = "button"; close.className = "hero-income-editor-close"; close.textContent = "Close";
    close.addEventListener("click", () => panel.classList.add("hidden"));
    heading.append(title, close); panel.appendChild(heading);
    if (!incomes.length) {
      const empty = document.createElement("p"); empty.className = "hero-income-editor-empty"; empty.textContent = "No income records yet."; panel.appendChild(empty); return;
    }
    const list = document.createElement("ul"); list.className = "hero-income-editor-list";
    incomes.forEach(item => {
      const row = document.createElement("li");
      const info = document.createElement("div"); info.className = "hero-income-editor-info";
      const name = document.createElement("strong"); name.textContent = item.title || "Income";
      const meta = document.createElement("small"); meta.textContent = `${item.date || ""} · ${formatRs(item.amount)}`;
      info.append(name, meta);
      const actions = document.createElement("div"); actions.className = "hero-income-editor-actions";
      const edit = document.createElement("button"); edit.type = "button"; edit.textContent = "Edit"; edit.addEventListener("click", () => onEdit(item.id));
      const del = document.createElement("button"); del.type = "button"; del.textContent = "Delete"; del.className = "delete"; del.addEventListener("click", () => onDelete(item.id));
      actions.append(edit, del); row.append(info, actions); list.appendChild(row);
    });
    panel.appendChild(list);
  }

  function renderCategoryDetail(panel, category, records, onAdd, onEdit, onDelete, onClose) {
    if (!panel) return;
    const rows = records.filter(x => x.type !== "income" && x.category === category).sort((a,b) => String(b.date).localeCompare(String(a.date)));
    const total = rows.reduce((sum,x) => sum + Number(x.amount || 0),0);
    panel.innerHTML = `<div class="category-detail-head"><div><small>Category expenses</small><h3 class="category-detail-title"></h3><strong class="category-detail-total"></strong></div><button type="button" class="secondary-btn category-close" aria-label="Collapse category">Close</button></div><div class="category-detail-actions"><button type="button" class="primary-btn category-add">＋ Add expense</button><span class="category-entry-count">${rows.length} entries</span></div><ul class="tx-list category-record-list"></ul><p class="empty-box category-empty hidden">No expenses in this category yet.</p>`;
    panel.querySelector(".category-detail-title").textContent = category;
    panel.querySelector(".category-detail-total").textContent = `Total spent ${formatRs(total)}`;
    panel.querySelector(".category-add").addEventListener("click", onAdd);
    panel.querySelector(".category-close").addEventListener("click", onClose);
    const list = panel.querySelector(".category-record-list");
    rows.forEach(item => list.appendChild(createRecordRow(item,onEdit,onDelete,true)));
    panel.querySelector(".category-empty").classList.toggle("hidden", rows.length > 0);
    panel.classList.remove("hidden");
  }

  function createRecordRow(item, onEdit, onDelete, showActions = true) {
    const isIncome = item.type === "income";
    const li = document.createElement("li");
    li.className = "tx-item";

    const left = document.createElement("div");
    left.className = "tx-left";

    const icon = document.createElement("div");
    icon.className = "tx-badge-icon";
    icon.textContent = isIncome ? "💰" : getIcon(item.category);

    const info = document.createElement("div");
    info.className = "tx-info";

    const title = document.createElement("span");
    title.className = "tx-title";
    title.textContent = item.title;

    const sub = document.createElement("span");
    sub.className = "tx-sub";
    sub.textContent = item.note
      ? `${item.category} • ${item.date} (${item.note})`
      : `${item.category} • ${item.date}`;

    info.append(title, sub);
    left.append(icon, info);

    const right = document.createElement("div");
    right.className = "tx-right";

    const amount = document.createElement("span");
    amount.className = isIncome ? "tx-amount income" : "tx-amount";
    amount.textContent = isIncome ? `+ ${formatRs(item.amount)}` : `- ${formatRs(item.amount)}`;

    const actions = document.createElement("div");
    actions.className = "tx-actions";

    if (showActions && !item.linked) {
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "mini-action";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => onEdit(item.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-action del";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => onDelete(item.id));

    actions.append(editBtn, delBtn);
    }
    right.append(amount, actions);
    li.append(left, right);
    return li;
  }

  function renderHome(records, budget, onEdit, onDelete) {
    const allTime = FinanceCore.summarize(records);
    const totalExpense = allTime.expense;
    const totalIncome = allTime.income;
    const netBalance = allTime.net;

    const heroBalance = document.getElementById("heroBalance");
    heroBalance.textContent = formatRs(netBalance);
    heroBalance.classList.toggle("negative", netBalance < 0);

    document.getElementById("budgetBadge").textContent = `Budget: ${formatRs(budget)}`;
    document.getElementById("homeTotalIncome").textContent = formatRs(totalIncome);
    document.getElementById("homeTotalExpense").textContent = formatRs(totalExpense);

    // Monthly budget must only include expenses from the current local month.
    const monthKey = getTodayISO().slice(0, 7);
    const monthlyStatus = FinanceCore.budgetStatus(records, budget, monthKey);
    const pct = monthlyStatus.usedPercent;
    const fill = document.getElementById("heroProgressBar");
    fill.style.width = `${Math.min(Math.max(pct, 0), 100)}%`;
    fill.classList.remove("warn", "over");

    const alertText = document.getElementById("budgetAlertText");
    if (budget <= 0) {
      alertText.textContent = "Set a monthly budget in Settings";
    } else if (pct >= 100) {
      fill.classList.add("over");
      alertText.textContent = "Alert! Monthly budget reached";
    } else if (pct >= 80) {
      fill.classList.add("warn");
      alertText.textContent = "Approaching budget limit";
    } else {
      alertText.textContent = "Budget is on track";
    }
    document.getElementById("budgetPercentLabel").textContent = `${pct}%`;

    const recentList = document.getElementById("recentExpenseList");
    const homeEmpty = document.getElementById("homeEmptyState");
    if (recentList) recentList.innerHTML = "";
    const recentItems = records.slice(0, 5);
    if (homeEmpty) homeEmpty.classList.toggle("hidden", recentItems.length > 0);
    if (recentList) recentItems.forEach((item) => recentList.appendChild(createRecordRow(item, onEdit, onDelete)));
    const incomeEditor = document.getElementById("heroIncomeEditor");
    if (incomeEditor && !incomeEditor.classList.contains("hidden")) renderIncomeEditor(incomeEditor, records, onEdit, onDelete);
  }

  function renderHistory(filteredItems, onEdit, onDelete) {
    const list = document.getElementById("fullExpenseList");
    const empty = document.getElementById("historyEmptyState");
    const totalChip = document.getElementById("filteredTotalBadge");

    const expSum = filteredItems
      .filter((x) => x.type !== "income")
      .reduce((s, x) => s + Number(x.amount || 0), 0);
    totalChip.textContent = formatRs(expSum);

    list.innerHTML = "";
    if (filteredItems.length === 0) {
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    filteredItems.forEach((item) => {
      list.appendChild(createRecordRow(item, onEdit, onDelete, false));
    });
  }

  function renderAnalytics(records, categories, rangeFrom = "", rangeTo = "") {
    const expenses = records.filter((x) => x.type !== "income");
    const allTime = FinanceCore.summarize(records);
    const monthKey = getTodayISO().slice(0, 7);
    const monthStats = FinanceCore.summarize(records, monthKey);
    const rangeRecords = records.filter((x) => (!rangeFrom || x.date >= rangeFrom) && (!rangeTo || x.date <= rangeTo));
    const rangeStats = FinanceCore.summarize(rangeRecords);
    const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
    setText("rangeIncomeVal", formatRs(rangeStats.income));
    setText("rangeExpenseVal", formatRs(rangeStats.expense));
    setText("rangeNetVal", formatRs(rangeStats.net));
    setText("rangeEntriesVal", String(rangeStats.transactionCount));
    const reportLabel = rangeFrom || rangeTo ? `${rangeFrom || "Beginning"} — ${rangeTo || "No end date"}` : "All dates";
    const reportTools = document.querySelector(".report-tools-card .section-header h2");
    if (reportTools) reportTools.textContent = `Date Range Summary`;
    const reportPeriod = document.getElementById("reportPeriodDescription");
    if (reportPeriod) reportPeriod.textContent = `Showing income, spending and linked financial movements for ${reportLabel.toLowerCase()}.`;
    const monthExpenseRecords = (rangeFrom || rangeTo)
      ? rangeRecords.filter((x) => x.type !== "income")
      : expenses.filter((x) => x.date && x.date.slice(0, 7) === monthKey);
    const daysWithSpending = new Set(monthExpenseRecords.map((x) => x.date)).size;
    document.getElementById("analyticsMonthLabel").textContent = (rangeFrom || rangeTo) ? reportLabel : new Date(`${monthKey}-01T12:00:00`).toLocaleDateString("en-PK", { month: "long", year: "numeric" });
    const displayedStats = (rangeFrom || rangeTo) ? rangeStats : monthStats;
    document.getElementById("monthIncomeVal").textContent = formatRs(displayedStats.income);
    document.getElementById("monthExpenseVal").textContent = formatRs(displayedStats.expense);
    document.getElementById("monthNetVal").textContent = formatRs(displayedStats.net);
    document.getElementById("monthNetVal").classList.toggle("negative", displayedStats.net < 0);
    document.getElementById("dailyAverageVal").textContent = formatRs(daysWithSpending ? displayedStats.expense / daysWithSpending : 0);
    document.getElementById("totalEntriesVal").textContent = String(displayedStats.transactionCount);

    let maxItem = null;
    monthExpenseRecords.forEach((item) => {
      if (!maxItem || Number(item.amount) > Number(maxItem.amount)) {
        maxItem = item;
      }
    });

    document.getElementById("highestExpenseVal").textContent = maxItem
      ? formatRs(maxItem.amount)
      : "Rs. 0";
    document.getElementById("highestExpenseName").textContent = maxItem
      ? `${maxItem.title} (${maxItem.category})`
      : "-";

    const totalExpense = displayedStats.expense;
    const breakdownSummary = document.getElementById("breakdownSummary");
    if (breakdownSummary) breakdownSummary.textContent = totalExpense > 0
      ? `Your expenses are grouped by category. Each percentage shows that category's share of ${formatRs(totalExpense)} total spending.`
      : "No spending recorded for this period yet. Add an expense to see your category breakdown.";
    const wrap = document.getElementById("analyticsBreakdown");
    wrap.innerHTML = "";

    const totals = FinanceCore.categoryTotals((rangeFrom || rangeTo) ? rangeRecords : records);
    const breakdownCats = totals.length
      ? totals
      : categories.filter((c) => c !== "Income").map((category) => ({ category, amount: 0 }));
    breakdownCats.forEach(({ category: cat, amount: catSum }) => {
      const pct = totalExpense > 0 ? Math.round((catSum / totalExpense) * 100) : 0;

      const row = document.createElement("div");
      row.className = "bd-row";

      const top = document.createElement("div");
      top.className = "bd-top";

      const label = document.createElement("span");
      label.textContent = `${getIcon(cat)} ${cat}`;

      const val = document.createElement("span");
      val.textContent = `${formatRs(catSum)} (${pct}%)`;

      top.append(label, val);

      const bar = document.createElement("div");
      bar.className = "bd-bar";

      const fill = document.createElement("div");
      fill.className = "bd-fill";
      fill.style.width = `${pct}%`;

      bar.appendChild(fill);
      row.append(top, bar);
      wrap.appendChild(row);
    });

    // Core module snapshot: keep the original report intact and add live balances.
    const analyticsRoot = document.getElementById("screen-analytics");
    if (analyticsRoot && window.AppCoreReady) {
      let snapshot = document.getElementById("coreFinanceSnapshot");
      if (!snapshot) {
        snapshot = document.createElement("section");
        snapshot.id = "coreFinanceSnapshot";
        snapshot.className = "white-card core-finance-snapshot";
        snapshot.innerHTML = '<div class="section-header"><h2>Khata Overview</h2><span class="report-month-label">All modules</span></div><div class="monthly-report-grid"><div><small>Account Balance</small><strong id="coreAccountsTotal">—</strong></div><div><small>Loan Outstanding</small><strong id="coreLoansTotal">—</strong></div><div><small>Saved Amount</small><strong id="coreSavingsTotal">—</strong></div><div><small>Shop Udhaar</small><strong id="coreUdhaarTotal">—</strong></div></div>';
        analyticsRoot.appendChild(snapshot);
      }
      const show = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = formatRs(value); };
      try {
        const accounts = window.AppAccountService ? AppAccountService.getAllBalances() : [];
        show("coreAccountsTotal", accounts.reduce((sum, x) => sum + Number(x.balance.balanceMinor || 0), 0) / 100);
        const loans = window.AppLoanService ? AppLoanService.getAll(undefined, true) : [];
        show("coreLoansTotal", loans.reduce((sum, loan) => sum + Math.max(0, Number(loan.amountMinor || 0) - Number(loan.settledAmountMinor || 0)), 0) / 100);
        const goals = window.AppSavingsService ? AppSavingsService.getAll(true) : [];
        show("coreSavingsTotal", goals.reduce((sum, goal) => sum + Number(goal.savedAmountMinor || 0), 0) / 100);
        const creditAccounts = window.AppUdhaarService ? AppUdhaarService.getAccountsList(true) : [];
        show("coreUdhaarTotal", creditAccounts.reduce((sum, account) => sum + Number(AppUdhaarService.getBalance(account.id).remainingMinor || 0), 0) / 100);
      } catch (error) {
        console.warn("Could not refresh Core finance report:", error);
      }
    }
  }

  return {
    formatRs,
    getTodayISO,
    populateCategorySelects,
    renderQuickCategories,
    renderCategoryDetail,
    renderHome,
    renderIncomeEditor,
    renderHistory,
    renderAnalytics
  };
})();
