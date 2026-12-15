(() => {
  const SCREEN_TITLES = {
    home: "My Khata",
    history: "History",
    analytics: "Report",
    settings: "Settings"
  };

  let state = {
    expenses: [],
    budget: 0,
    categories: [],
    activeScreen: "home",
    editingId: null,
    recordType: "expense",
    timeFilter: "ALL",
    categoryFilter: "ALL",
    typeFilter: "ALL",
    searchQuery: "",
    historyFromDate: "",
    historyToDate: "",
    reportFromDate: "",
    reportToDate: "",
    activeCategory: null
  };

  const sheetBackdrop = document.getElementById("entrySheetBackdrop");
  const expenseForm = document.getElementById("expenseForm");
  const sheetTitle = document.getElementById("sheetTitle");
  const typeExpenseBtn = document.getElementById("typeExpenseBtn");
  const typeIncomeBtn = document.getElementById("typeIncomeBtn");
  const amountInput = document.getElementById("amountInput");
  const titleInput = document.getElementById("titleInput");
  const categoryInput = document.getElementById("categoryInput");
  const dateInput = document.getElementById("dateInput");
  const noteInput = document.getElementById("noteInput");
  const settingsBudgetInput = document.getElementById("settingsBudgetInput");
  const customCategoryInput = document.getElementById("customCategoryInput");
  const quickCatsContainer = document.getElementById("quickCatsContainer");
  const toastEl = document.getElementById("toast");

  const calcModalBackdrop = document.getElementById("calcModalBackdrop");
  const calcDisplay = document.getElementById("calcDisplay");
  let calcExpr = "";

  const overflowBackdrop = document.getElementById("overflowBackdrop");
  const overflowMenuList = document.getElementById("overflowMenuList");

  let toastTimer = null;

  function showToast(msg, actionLabel = "", actionCallback = null) {
    if (!toastEl) return;
    toastEl.replaceChildren();
    const message = document.createElement("span");
    message.textContent = msg;
    toastEl.appendChild(message);
    if (actionLabel && typeof actionCallback === "function") {
      const action = document.createElement("button");
      action.type = "button";
      action.className = "toast-action";
      action.textContent = actionLabel;
      action.addEventListener("click", () => {
        clearTimeout(toastTimer);
        toastEl.classList.add("hidden");
        actionCallback();
      }, { once: true });
      toastEl.appendChild(action);
    }
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), actionLabel ? 7000 : 2300);
  }

  function updateKhataHeaderTitle() {
    const titleEl = document.getElementById("screenTitle");
    if (!titleEl) return;

    if (state.activeScreen !== "home") {
      titleEl.textContent = SCREEN_TITLES[state.activeScreen] || "My Khata";
      return;
    }

    if (window.AppCoreReady && window.AppKhataContext) {
      const ctx = AppKhataContext.getContext();
      if (ctx && ctx.valid && ctx.khata && ctx.khata.name) {
        titleEl.textContent = ctx.khata.name;
        return;
      }
    }

    titleEl.textContent = "My Khata";
  }

  function setRecordType(type) {
    state.recordType = type;
    const isIncome = type === "income";

    typeExpenseBtn.classList.toggle("active-expense", !isIncome);
    typeIncomeBtn.classList.toggle("active-income", isIncome);

    if (isIncome && state.categories.includes("Income") && !state.editingId) {
      categoryInput.value = "Income";
    } else if (!isIncome && categoryInput.value === "Income") {
      categoryInput.value = state.categories[0] || "Food";
    }
  }

  function switchScreen(screenName) {
    state.activeScreen = screenName;
    updateKhataHeaderTitle();

    document.querySelectorAll(".screen").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `screen-${screenName}`);
    });

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.screen === screenName);
    });

    if (screenName === "settings") {
      settingsBudgetInput.value = state.budget > 0 ? state.budget : "";
    }
  }

  function openEntrySheet(
    presetCategory = null,
    editItem = null,
    forceType = "expense"
  ) {
    if (editItem) {
      state.editingId = editItem.id;
      sheetTitle.textContent = "Edit Record";

      setRecordType(
        editItem.type === "income" ? "income" : "expense"
      );

      amountInput.value = editItem.amount;
      titleInput.value = editItem.title;
      categoryInput.value = editItem.category;
      dateInput.value = editItem.date;
      noteInput.value = editItem.note || "";
    } else {
      state.editingId = null;
      sheetTitle.textContent =
        forceType === "income" ? "Add Income" : "Add Expense";

      expenseForm.reset();
      dateInput.value = AppUI.getTodayISO();
      setRecordType(forceType);

      if (presetCategory && state.categories.includes(presetCategory)) {
        categoryInput.value = presetCategory;
      }
    }

    sheetBackdrop.classList.remove("hidden");
    setTimeout(() => amountInput.focus(), 60);
  }

  function closeEntrySheet() {
    state.editingId = null;
    sheetBackdrop.classList.add("hidden");
  }

  function getDisplayRecords() {
    const records = state.expenses.slice();
    try {
      if (window.AppCoreReady && window.AppTransactionService) {
        AppTransactionService.getAll().forEach(tx => {
          const meta = tx.metadata || {};
          if (!meta.source) return;
          let type = null, label = tx.title || "Ledger movement";
          if (meta.source === "loan") {
            if (meta.movement === "borrowed" || meta.movement === "lent-repayment") type = "income";
            if (meta.movement === "lent" || meta.movement === "borrowed-repayment") type = "expense";
            label = meta.movement === "borrowed" ? "Money borrowed" : meta.movement === "lent" ? "Money lent" : meta.movement === "borrowed-repayment" ? "Loan repayment" : "Loan amount received";
          } else if (meta.source === "udhaar" && meta.movement === "payment") {
            type = "expense"; label = "Shop payment";
          } else if (meta.source === "savings") {
            type = meta.movement === "deposit" ? "expense" : "income";
            label = meta.movement === "deposit" ? "Savings deposit" : "Savings withdrawal";
          }
          if (!type) return;
          records.push({ id: `core-${tx.id}`, amount: Number(tx.amountMinor || 0) / 100, title: label, category: meta.source === "loan" ? "Loans" : meta.source === "udhaar" ? "Shop payment" : "Savings", date: tx.date || "", note: tx.description || "", type, linked: true });
        });
      }
    } catch (error) { console.warn("Could not load linked ledger movements", error); }
    return records.sort((a,b) => String(b.date).localeCompare(String(a.date)));
  }

  function handleEdit(id) {
    const target = state.expenses.find((x) => x.id === id);

    if (target) {
      openEntrySheet(null, target);
    }
  }

  function handleDelete(id) {
    const record = state.expenses.find((item) => item.id === id);
    if (!record) return;

    const confirmed = document.getElementById("deleteConfirmBackdrop");
    if (confirmed) {
      confirmed.classList.remove("hidden");
      const message = confirmed.querySelector("[data-confirm-message]");
      if (message) message.textContent = `Delete “${record.title}”? You can undo this action for 7 seconds.`;
      const yes = confirmed.querySelector("[data-confirm-yes]");
      const no = confirmed.querySelector("[data-confirm-no]");
      if (yes) yes.onclick = () => { confirmed.classList.add("hidden"); performDelete(); };
      if (no) no.onclick = () => confirmed.classList.add("hidden");
      return;
    }
    performDelete();
    function performDelete() {

    const previous = state.expenses;
    state.expenses = previous.filter((item) => item.id !== id);

    if (!AppStorage.saveData(state.expenses, state.budget, state.categories)) {
      state.expenses = previous;
      showToast("Could not delete record. Existing data was kept.");
      return;
    }

    if (window.AppActivityLog) AppActivityLog.record("transaction:deleted", { category: record.category, title: record.title, detail: `${record.type} · Rs. ${Number(record.amount).toLocaleString("en-PK")}`, recordId: record.id });
    refreshApp();
    showToast("Record deleted", "Undo", () => {
      if (state.expenses.some((item) => item.id === record.id)) return;
      const beforeUndo = state.expenses;
      state.expenses = [...state.expenses, record];
      if (!AppStorage.saveData(state.expenses, state.budget, state.categories)) {
        state.expenses = beforeUndo;
        showToast("Undo failed. Existing data was kept.");
        return;
      }
      if (window.AppActivityLog) AppActivityLog.record("transaction:restored", { category: record.category, title: record.title, detail: `${record.type} · Rs. ${Number(record.amount).toLocaleString("en-PK")}`, recordId: record.id });
      refreshApp();
      showToast("Record restored");
    });
    }
  }

  function seedHistoryFromExistingRecords() {
    if (!window.AppActivityLog || !window.AppKhataContext) return;
    try {
      const ctx = AppKhataContext.getContext();
      if (!ctx || !ctx.valid || !ctx.khataId) return;
      const marker = `mykhata-history-seeded-v1:${ctx.khataId}`;
      if (localStorage.getItem(marker) === "1") return;
      const existingIds = new Set(AppActivityLog.getAll()
        .filter(x => String(x.action || "").startsWith("transaction:") && x.recordId)
        .map(x => String(x.recordId)));
      state.expenses.forEach(item => {
        if (existingIds.has(String(item.id))) return;
        AppActivityLog.record("transaction:created", {
          category: item.category || (item.type === "income" ? "Income" : "Other"),
          title: item.title || (item.type === "income" ? "Income" : "Expense"),
          detail: `${item.type === "income" ? "Income" : "Expense"} · Rs. ${Number(item.amount || 0).toLocaleString("en-PK")}`,
          recordId: item.id,
          date: item.date || AppUI.getTodayISO()
        });
      });
      localStorage.setItem(marker, "1");
    } catch (error) {
      console.warn("Could not prepare independent history entries", error);
    }
  }

  function renderActivityLog() {
    const list = document.getElementById("activityLogList");
    const empty = document.getElementById("activityLogEmpty");
    const count = document.getElementById("historyEntryCount");
    if (!list || !window.AppActivityLog) return;
    const rows = AppActivityLog.getAll()
      .filter(x => String(x.action || "").startsWith("transaction:"))
      .sort((a, b) => String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || "")));
    list.replaceChildren();
    rows.forEach(entry => {
      const li = document.createElement("li"); li.className = "tx-item history-activity-item";
      const left = document.createElement("div"); left.className = "tx-left";
      const title = document.createElement("span"); title.className = "tx-title"; title.textContent = entry.title || "Transaction activity";
      const sub = document.createElement("span"); sub.className = "tx-sub";
      const dateText = entry.date || (entry.createdAt ? new Date(entry.createdAt).toLocaleDateString("en-PK") : "");
      sub.textContent = [entry.category || "Transactions", dateText].filter(Boolean).join(" · ");
      left.append(title, sub);
      if (entry.detail) { const detail = document.createElement("span"); detail.className = "tx-sub"; detail.textContent = entry.detail; left.appendChild(detail); }
      li.appendChild(left); list.appendChild(li);
    });
    if (count) count.textContent = `${rows.length} ${rows.length === 1 ? "entry" : "entries"}`;
    if (empty) empty.classList.toggle("hidden", rows.length > 0);
    const clearButton = document.getElementById("clearHistoryBtn");
    if (clearButton) clearButton.disabled = rows.length === 0;
  }

  function askClearHistoryConfirmation() {
    return new Promise(resolve => {
      const backdrop = document.getElementById("deleteConfirmBackdrop");
      if (!backdrop) { resolve(false); return; }
      const message = backdrop.querySelector("[data-confirm-message]");
      const yes = backdrop.querySelector("[data-confirm-yes]");
      const no = backdrop.querySelector("[data-confirm-no]");
      const title = document.getElementById("deleteConfirmTitle");
      const oldTitle = title ? title.textContent : "Confirm deletion";
      const oldYes = yes ? yes.textContent : "Delete";
      if (title) title.textContent = "Clear history?";
      if (message) message.textContent = "Only the History list will be cleared. Income, expenses, category records, Home balance and Reports will remain unchanged.";
      if (yes) yes.textContent = "Clear history";
      backdrop.classList.remove("hidden");
      const finish = result => {
        backdrop.classList.add("hidden");
        if (title) title.textContent = oldTitle;
        if (yes) yes.textContent = oldYes;
        if (yes) yes.onclick = null;
        if (no) no.onclick = null;
        resolve(result);
      };
      if (yes) yes.onclick = () => finish(true);
      if (no) no.onclick = () => finish(false);
    });
  }

  function refreshApp() {
    updateKhataHeaderTitle();

    AppUI.populateCategorySelects(state.categories, null, categoryInput);

    // Build the display list before passing it to the category renderer.
    // Keeping this above the callback setup avoids a temporal-dead-zone error.
    const displayRecords = getDisplayRecords();

    AppUI.renderQuickCategories(
      quickCatsContainer,
      state.categories,
      (cat) => {
        state.activeCategory = state.activeCategory === cat ? null : cat;
        refreshApp();
      },
      state.expenses,
      state.activeCategory,
      (cat) => openEntrySheet(cat, null, "expense"),
      handleEdit,
      handleDelete
    );

    AppUI.renderHome(
      displayRecords,
      state.budget,
      handleEdit,
      handleDelete
    );

    renderActivityLog();

    AppUI.renderAnalytics(
      displayRecords,
      state.categories,
      state.reportFromDate,
      state.reportToDate
    );

    CategoryRings.render(
      document.getElementById("categoryRingsMount"),
      state.expenses,
      state.categories
    );
  }

  /* Calculator Logic */

  function evaluateCalcExpression(expr) {
    const sanitized = expr.replace(/[^0-9+\-*/.%]/g, "");

    if (!sanitized) return "0";

    const withPercent = sanitized.replace(
      /(\d+(?:\.\d+)?)%/g,
      "($1/100)"
    );

    const result = Function(
      `"use strict"; return (${withPercent});`
    )();

    if (!Number.isFinite(result)) return "Error";

    return String(
      Math.round(result * 10000) / 10000
    );
  }

  document
    .getElementById("headerCalcBtn")
    .addEventListener("click", () => {
      calcModalBackdrop.classList.remove("hidden");
    });

  document
    .getElementById("closeCalcBtn")
    .addEventListener("click", () => {
      calcModalBackdrop.classList.add("hidden");
    });

  calcModalBackdrop.addEventListener("click", (e) => {
    if (e.target === calcModalBackdrop) {
      calcModalBackdrop.classList.add("hidden");
    }
  });

  document.querySelectorAll(".calc-key").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.calc;

      if (key === "C") {
        calcExpr = "";
        calcDisplay.textContent = "0";
        return;
      }

      if (key === "DEL") {
        calcExpr = calcExpr.slice(0, -1);
        calcDisplay.textContent = calcExpr || "0";
        return;
      }

      if (key === "=") {
        const res = evaluateCalcExpression(calcExpr);

        calcExpr = res === "Error" ? "" : res;
        calcDisplay.textContent = res;
        return;
      }

      calcExpr += key;
      calcDisplay.textContent = calcExpr;
    });
  });

  document
    .getElementById("useCalcValueBtn")
    .addEventListener("click", () => {
      const num = Number(calcDisplay.textContent);

      if (!Number.isFinite(num) || num <= 0) {
        showToast("Calculate a positive number first");
        return;
      }

      calcModalBackdrop.classList.add("hidden");
      openEntrySheet();
      amountInput.value = String(num);
    });

  /* Three-dot More Options Drawer */

  function buildOverflowMenu() {
    const actions = [
      {
        title: "Account & Profile",
        run: () => document.getElementById("myKhataAccountBtn")?.click()
      },
      {
        title: "Home / Khata Dashboard",
        run: () => switchScreen("home")
      },
      {
        title: "Settings & Preferences",
        run: () => switchScreen("settings")
      },
      ...[
        ["loans", "Loans / Udhaar"],
        ["savings", "Savings"], ["credit", "Shop Udhaar"]
      ].map(([moduleId, label]) => ({
        title: label,
        run: () => {
          const tile = document.querySelector(`[data-module="${moduleId}"]`);
          if (tile) tile.click();
          else showToast("This section is not available yet.");
        }
      })),
      {
        title: "Quick Add Income",
        run: () => openEntrySheet("Income", null, "income")
      },
      {
        title: "Add Custom Category",
        run: () => switchScreen("settings")
      },
      {
        title: "Export CSV Report",
        run: () => {
          AppStorage.exportCSV(state.expenses);
          showToast("CSV report exported");
        }
      },
      {
        title: "Copy Summary Text",
        run: () => {
          const totals = FinanceCore.summarize(state.expenses);

          const summary =
            `My Khata Summary (${AppUI.getTodayISO()}): ` +
            `Income ${AppUI.formatRs(totals.income)} | ` +
            `Spent ${AppUI.formatRs(totals.expense)} | ` +
            `Net ${AppUI.formatRs(totals.net)}`;

          if (
            navigator.clipboard &&
            navigator.clipboard.writeText
          ) {
            navigator.clipboard.writeText(summary)
              .then(() => showToast("Summary copied"))
              .catch(() => showToast(summary));
          } else {
            showToast("Summary ready");
          }
        }
      },
      {
        title: "Daily Average Expense",
        run: () => {
          const expList = state.expenses.filter(
            (x) => x.type !== "income"
          );

          const totalExp =
            FinanceCore.summarize(expList).expense;

          const uniqueDays =
            new Set(expList.map((x) => x.date)).size || 1;

          showToast(
            `Avg / day: ${AppUI.formatRs(totalExp / uniqueDays)}`
          );
        }
      },
      {
        title: "Top Spending Category",
        run: () => {
          const top = FinanceCore.categoryTotals(state.expenses)[0];

          showToast(
            top
              ? `Top: ${top.category} (${AppUI.formatRs(top.amount)})`
              : "No expenses yet"
          );
        }
      },
      {
        title: "Budget Status Check",
        run: () => {
          const monthKey = AppUI.getTodayISO().slice(0, 7);

          const status = FinanceCore.budgetStatus(
            state.expenses,
            state.budget,
            monthKey
          );

          const pct = status.usedPercent;

          showToast(
            state.budget > 0
              ? `Used ${pct}% of ${AppUI.formatRs(state.budget)}`
              : "Budget not set yet"
          );
        }
      },
      {
        title: "Download JSON Backup",
        run: () => {
          AppStorage.exportJSON(
            state.expenses,
            state.budget,
            state.categories
          );

          showToast("Backup downloaded");
        }
      },
      {
        title: "Open Spending Report",
        run: () => switchScreen("analytics")
      }
    ];

    overflowMenuList.innerHTML = "";

    actions.forEach((act) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dot-action-item";

      const left = document.createElement("span");
      left.className = "dot-action-left";

      const marker = document.createElement("span");
      marker.className = "dot-menu-marker";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = "›";

      const label = document.createElement("span");
      label.textContent = act.title;

      left.append(marker, label);

      btn.append(left);

      btn.addEventListener("click", () => {
        closeOverflowMenu();
        act.run();
      });

      overflowMenuList.appendChild(btn);
    });
  }

  function closeOverflowMenu() {
    overflowBackdrop.classList.add("hidden");
    document.getElementById("moreMenuBtn").setAttribute("aria-expanded", "false");
  }

  document.getElementById("moreMenuBtn").addEventListener("click", () => {
    buildOverflowMenu();
    overflowBackdrop.classList.remove("hidden");
    document.getElementById("moreMenuBtn").setAttribute("aria-expanded", "true");
  });

  document.getElementById("closeOverflowBtn").addEventListener("click", closeOverflowMenu);
  overflowBackdrop.addEventListener("click", (e) => {
    if (e.target === overflowBackdrop) closeOverflowMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overflowBackdrop.classList.contains("hidden")) closeOverflowMenu();
  });

  /* Navigation & Sheet */

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchScreen(btn.dataset.screen);
    });
  });

  document
    .getElementById("seeAllBtn")
    .addEventListener("click", () => {
      switchScreen("history");
    });

  document
    .getElementById("quickIncomeOpenBtn")
    .addEventListener("click", () => {
      openEntrySheet("Income", null, "income");
    });

  document.getElementById("editIncomeOpenBtn")?.addEventListener("click", () => {
    const panel = document.getElementById("heroIncomeEditor");
    if (!panel) return;
    const opening = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !opening);
    if (opening) AppUI.renderIncomeEditor(panel, getDisplayRecords(), handleEdit, handleDelete);
  });

  document
    .getElementById("fabAddBtn")
    .addEventListener("click", () => {
      openEntrySheet();
    });

  document
    .getElementById("closeSheetBtn")
    .addEventListener("click", closeEntrySheet);

  typeExpenseBtn.addEventListener(
    "click",
    () => setRecordType("expense")
  );

  typeIncomeBtn.addEventListener(
    "click",
    () => setRecordType("income")
  );

  sheetBackdrop.addEventListener("click", (e) => {
    if (e.target === sheetBackdrop) {
      closeEntrySheet();
    }
  });

  expenseForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const amount = Number(amountInput.value);
    const title = titleInput.value.trim();
    const category = categoryInput.value;
    const date = dateInput.value || AppUI.getTodayISO();
    const note = noteInput.value.trim();

    if (
      !title ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1e15
    ) {
      showToast("Enter a valid title and amount");
      return;
    }

    if (!state.categories.includes(category)) {
      showToast("Please select a valid category");
      return;
    }

    const dateParts = date.split("-").map(Number);

    const parsedDate = new Date(
      Date.UTC(
        dateParts[0],
        dateParts[1] - 1,
        dateParts[2]
      )
    );

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      parsedDate.getUTCFullYear() !== dateParts[0] ||
      parsedDate.getUTCMonth() !== dateParts[1] - 1 ||
      parsedDate.getUTCDate() !== dateParts[2]
    ) {
      showToast("Please select a valid date");
      return;
    }

    const normalizedAmount = FinanceCore.roundMoney(amount);

    if (normalizedAmount <= 0) {
      showToast("Amount must be at least 0.01");
      return;
    }

    const previousExpenses = state.expenses;

    if (state.editingId) {
      state.expenses = state.expenses.map((item) =>
        item.id === state.editingId
          ? {
              ...item,
              amount: normalizedAmount,
              title,
              category,
              date,
              note,
              type: state.recordType
            }
          : item
      );

      showToast("Record updated");
    } else {
      state.expenses.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        amount: normalizedAmount,
        title,
        category,
        date,
        note,
        type: state.recordType
      });

      showToast(
        state.recordType === "income"
          ? "Income added"
          : "Expense saved"
      );
    }

    if (
      !AppStorage.saveData(
        state.expenses,
        state.budget,
        state.categories
      )
    ) {
      state.expenses = previousExpenses;
      showToast(
        "Could not save. Please check available device storage."
      );
      return;
    }

    if (window.AppActivityLog) {
      const changed = state.expenses.find(x => x.id === (state.editingId || (state.expenses[0] && state.expenses[0].id)));
      AppActivityLog.record(state.editingId ? "transaction:updated" : "transaction:created", {
        category, title, detail: `${state.recordType} · Rs. ${normalizedAmount.toLocaleString("en-PK")}`,
        recordId: changed && changed.id,
        date: changed && changed.date ? changed.date : date
      });
    }
    closeEntrySheet();
    refreshApp();
  });

  document.getElementById("clearHistoryBtn")?.addEventListener("click", async () => {
    if (!window.AppActivityLog) { showToast("History service is unavailable"); return; }
    const visibleEntries = AppActivityLog.getAll().filter(x => String(x.action || "").startsWith("transaction:")).length;
    if (!visibleEntries) { renderActivityLog(); return; }
    const approved = await askClearHistoryConfirmation();
    if (!approved) return;
    // Only independent activity-log rows are removed. No financial repository is touched.
    AppActivityLog.clear();
    renderActivityLog();
    showToast(`History cleared (${visibleEntries} entries). Your financial records and balance are unchanged.`);
  });

  ["reportFromDate", "reportToDate"].forEach((id) => {
    document.getElementById(id).addEventListener("change", (e) => {
      state[id] = e.target.value;
      if (state.reportFromDate && state.reportToDate && state.reportFromDate > state.reportToDate) {
        showToast("From date cannot be after To date");
        state[id] = ""; e.target.value = "";
      }
      refreshApp();
    });
  });
  document.getElementById("printReportBtn").addEventListener("click", () => window.print());

  /* Settings */

  document
    .getElementById("settingsSaveBudgetBtn")
    .addEventListener("click", () => {
      const val = Number(settingsBudgetInput.value);

      if (!Number.isFinite(val) || val < 0) {
        showToast("Enter a valid budget amount");
        return;
      }

      const previousBudget = state.budget;
      state.budget = val;

      if (
        !AppStorage.saveData(
          state.expenses,
          state.budget,
          state.categories
        )
      ) {
        state.budget = previousBudget;
        showToast("Could not save budget. Check device storage.");
        return;
      }

      refreshApp();
      showToast("Monthly budget saved");
    });

  document
    .getElementById("addCustomCategoryBtn")
    .addEventListener("click", () => {
      const name = customCategoryInput.value.trim();

      if (!name) {
        showToast("Enter a category name");
        return;
      }

      const exists = state.categories.some(
        (c) => c.toLowerCase() === name.toLowerCase()
      );

      if (exists) {
        showToast("Category already exists");
        return;
      }

      if (name.length > 40) {
        showToast("Category name must be 40 characters or fewer");
        return;
      }

      const previousCategories = [...state.categories];
      state.categories.push(name);

      if (
        !AppStorage.saveData(
          state.expenses,
          state.budget,
          state.categories
        )
      ) {
        state.categories = previousCategories;
        showToast("Could not save category. Check device storage.");
        return;
      }

      customCategoryInput.value = "";
      if (window.AppActivityLog) AppActivityLog.record("category:created", { category: name, title: `Category added · ${name}` });
      refreshApp();
      showToast("Category added");
    });

  document
    .getElementById("exportCsvBtn")
    .addEventListener("click", () => {
      AppStorage.exportCSV(state.expenses);
      showToast("CSV report exported");
    });

  document
    .getElementById("exportBackupBtn")
    .addEventListener("click", () => {
      AppStorage.exportJSON(
        state.expenses,
        state.budget,
        state.categories
      );

      showToast("Backup downloaded");
    });

  document
    .getElementById("importBackupInput")
    .addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const restored = await AppStorage.parseBackupFile(file);

        const previous = {
          expenses: state.expenses,
          budget: state.budget,
          categories: state.categories
        };

        // Restore the full Core database first when the backup contains it.
        // Older v3 backups remain supported and restore legacy records only.
        if (restored.coreDatabase && window.AppDatabase && typeof AppDatabase.importData === "function") {
          AppDatabase.importData(restored.coreDatabase);
        }

        state.expenses = restored.expenses;
        state.budget = restored.budget;
        state.categories = restored.categories;

        if (
          !AppStorage.saveData(
            state.expenses,
            state.budget,
            state.categories
          )
        ) {
          state.expenses = previous.expenses;
          state.budget = previous.budget;
          state.categories = previous.categories;

          showToast(
            "Restore failed. Your existing data was kept."
          );
          return;
        }

        refreshApp();
        showToast("Backup restored");
      } catch (err) {
        showToast(err.message || "Could not restore backup");
      }

      e.target.value = "";
    });

  document
    .getElementById("clearAllDataBtn")
    .addEventListener("click", async () => {
      const approved = window.MyKhataConfirm
        ? await window.MyKhataConfirm.ask("This will clear the local income, expense and budget records. This cannot be undone.", "Clear all records?")
        : false;
      if (!approved) return;

      const previous = {
        expenses: state.expenses,
        budget: state.budget
      };

      state.expenses = [];
      state.budget = 0;

      if (
        !AppStorage.saveData(
          state.expenses,
          state.budget,
          state.categories
        )
      ) {
        state.expenses = previous.expenses;
        state.budget = previous.budget;

        showToast(
          "Could not clear data. Existing data was kept."
        );
        return;
      }

      refreshApp();
      showToast("All data cleared");
    });

  const trendBackdrop = document.getElementById(
    "trendChartModalBackdrop"
  );

  document
    .getElementById("openTrendChartBtn")
    ?.addEventListener("click", () => {
      IncomeExpenseTrendChart.openModal(state.expenses);
    });

  document
    .getElementById("closeTrendChartBtn")
    ?.addEventListener("click", () => {
      IncomeExpenseTrendChart.closeModal();
    });

  trendBackdrop?.addEventListener("click", (e) => {
    if (e.target === trendBackdrop) {
      IncomeExpenseTrendChart.closeModal();
    }
  });

  /* App Initialization */

  let appBooted = false;

  function bootApp(options = {}) {
    if (appBooted) return;

    try {
      const saved = AppStorage.loadData();

      state.expenses = saved.expenses;
      state.budget = saved.budget;
      state.categories = saved.categories;
      seedHistoryFromExistingRecords();

      document.getElementById("todayDateLabel").textContent =
        AppUI.getTodayISO();

      refreshApp();
      appBooted = true;

      if (options.coreUnavailable) {
        console.error(
          "My Khata: Core bootstrap did not complete. Started the local interface as a fallback."
        );

        showToast(
          "App opened in local mode. Please check Core initialization."
        );
      }
    } catch (error) {
      console.error(
        "My Khata: Home screen initialization failed.",
        error
      );

      showToast(
        "Home screen could not load. Please check browser console."
      );
    }
  }

  if (window.AppCoreReady) {
    bootApp();
  } else {
    // Wait for Core System to become ready.
    window.addEventListener(
      "mykhata:core-ready",
      () => bootApp(),
      { once: true }
    );

    // Fallback if Core System does not become ready.
    window.setTimeout(() => {
      if (!appBooted && !window.AppCoreReady) {
        bootApp({ coreUnavailable: true });
      }
    }, 1200);
  }
})();
