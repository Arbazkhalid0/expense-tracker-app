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
  const historyCategoryFilter = document.getElementById("historyCategoryFilter");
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

  function getFilteredRecords() {
    const todayStr = AppUI.getTodayISO();
    const now = new Date();

    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const q = state.searchQuery.trim().toLowerCase();

    return getDisplayRecords().filter((item) => {
      // Main History is reserved for regular income/expense records.
      // Loans, savings and shop-ledger movements remain in their own modules
      // and continue contributing to Home totals and Reports.
      if (item.linked) return false;
      if (
        state.categoryFilter !== "ALL" &&
        item.category !== state.categoryFilter
      ) {
        return false;
      }

      if (state.typeFilter === "INCOME" && item.type !== "income") {
        return false;
      }

      if (state.typeFilter === "EXPENSE" && item.type === "income") {
        return false;
      }

      if (
        state.timeFilter === "TODAY" &&
        item.date !== todayStr
      ) {
        return false;
      }

      if (state.timeFilter === "WEEK") {
        const itemDate = new Date(`${item.date}T00:00:00`);

        const diffDays = Math.floor(
          (startOfToday - itemDate) / 86400000
        );

        if (
          !Number.isFinite(diffDays) ||
          diffDays < 0 ||
          diffDays >= 7
        ) {
          return false;
        }
      }

      if (state.timeFilter === "MONTH") {
        if (!item.date.startsWith(todayStr.slice(0, 7))) return false;
      }
      if (state.historyFromDate && item.date < state.historyFromDate) return false;
      if (state.historyToDate && item.date > state.historyToDate) return false;

      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchNote = (item.note || "").toLowerCase().includes(q);
        const matchAmount = String(item.amount).includes(q);

        if (!matchTitle && !matchNote && !matchAmount) {
          return false;
        }
      }

      return true;
    });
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

  function renderActivityLog() {
    const list = document.getElementById("activityLogList");
    const empty = document.getElementById("activityLogEmpty");
    const filter = document.getElementById("activityCategoryFilter");
    if (!list || !window.AppActivityLog) return;
    const all = AppActivityLog.getAll();
    const selected = filter ? filter.value : "ALL";
    const categories = [...new Set(all.map(x => x.category).filter(Boolean))].sort();
    if (filter) {
      const previous = filter.value || "ALL";
      filter.innerHTML = '<option value="ALL">All activity categories</option>' + categories.map(c => `<option value="${String(c).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}">${String(c).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}</option>`).join("");
      filter.value = categories.includes(previous) ? previous : "ALL";
    }
    const rows = all.filter(x => !filter || filter.value === "ALL" || x.category === filter.value);
    list.innerHTML = rows.map(x => `<li class="tx-item"><div class="tx-left"><span class="tx-title">${String(x.title || x.action).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}</span><span class="tx-sub">${String(x.category || "General")} · ${new Date(x.createdAt).toLocaleString()}</span>${x.detail ? `<span class="tx-sub">${String(x.detail).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}</span>` : ""}</div><button type="button" class="mini-action del activity-remove" data-id="${x.id}">Remove</button></li>`).join("");
    if (empty) empty.classList.toggle("hidden", rows.length > 0);
    list.querySelectorAll(".activity-remove").forEach(btn => btn.addEventListener("click", async () => {
      const ok = window.MyKhataConfirm ? await MyKhataConfirm.ask("Remove this activity entry only? Financial records will remain unchanged.", "Remove activity") : false;
      if (ok) { AppActivityLog.remove(btn.dataset.id); renderActivityLog(); }
    }));
  }

  function renderSelectedCategory() {
    const panel = document.getElementById("categoryDetailPanel");
    if (!panel) return;
    if (!state.activeCategory) { panel.classList.add("hidden"); panel.innerHTML = ""; return; }
    AppUI.renderCategoryDetail(panel, state.activeCategory, state.expenses,
      () => openEntrySheet(state.activeCategory, null, "expense"),
      handleEdit, handleDelete,
      () => { state.activeCategory = null; panel.classList.add("hidden"); panel.innerHTML = ""; }
    );
  }

  function refreshApp() {
    updateKhataHeaderTitle();

    AppUI.populateCategorySelects(
      state.categories,
      historyCategoryFilter,
      categoryInput
    );

    // Build the display list before passing it to the category renderer.
    // Keeping this above the callback setup avoids a temporal-dead-zone error.
    const displayRecords = getDisplayRecords();

    AppUI.renderQuickCategories(
      quickCatsContainer,
      state.categories,
      (cat) => {
        state.activeCategory = cat;
        renderSelectedCategory();
      }
    );
    renderSelectedCategory();

    AppUI.renderHome(
      displayRecords,
      state.budget,
      handleEdit,
      handleDelete
    );

    AppUI.renderHistory(
      getFilteredRecords(),
      handleEdit,
      handleDelete
    );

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
        title: "Reset History Filters",
        run: () => {
          state.timeFilter = "ALL";
          state.categoryFilter = "ALL";
          state.typeFilter = "ALL";

          document.getElementById("historyTypeFilter").value = "ALL";

          state.searchQuery = "";
          state.historyFromDate = ""; state.historyToDate = "";
          document.getElementById("historyFromDate").value = "";
          document.getElementById("historyToDate").value = "";

          document.getElementById("historySearchInput").value = "";

          historyCategoryFilter.value = "ALL";

          document
            .querySelectorAll("#timeFilterGroup .pill-btn")
            .forEach((b) => {
              b.classList.toggle(
                "active",
                b.dataset.time === "ALL"
              );
            });

          switchScreen("history");
          refreshApp();
          showToast("Filters reset");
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
        recordId: changed && changed.id
      });
    }
    closeEntrySheet();
    refreshApp();
  });

  document.getElementById("activityCategoryFilter")?.addEventListener("change", renderActivityLog);
  document.getElementById("clearActivityLogBtn")?.addEventListener("click", async () => {
    const ok = window.MyKhataConfirm ? await MyKhataConfirm.ask("Clear the Activity Log only? Income, expenses, category records, balances and reports will not change.", "Clear activity log") : false;
    if (ok && window.AppActivityLog) { const n=AppActivityLog.clear(); renderActivityLog(); showToast(`${n} activity entries removed`); }
  });
  document.getElementById("clearActivityCategoryBtn")?.addEventListener("click", async () => {
    const category=document.getElementById("activityCategoryFilter")?.value || "ALL";
    if(category === "ALL") { showToast("Choose a category first"); return; }
    const ok = window.MyKhataConfirm ? await MyKhataConfirm.ask(`Clear activity entries for ${category} only? Financial records will remain unchanged.`, "Clear category activity") : false;
    if(ok && window.AppActivityLog) { const n=AppActivityLog.clear(category); renderActivityLog(); showToast(`${n} entries removed from activity log`); }
  });

  /* Filters */

  document
    .getElementById("historySearchInput")
    .addEventListener("input", (e) => {
      state.searchQuery = e.target.value;

      AppUI.renderHistory(
        getFilteredRecords(),
        handleEdit,
        handleDelete
      );
    });

  document
    .getElementById("historyTypeFilter")
    .addEventListener("change", (e) => {
      state.typeFilter = e.target.value;

      AppUI.renderHistory(
        getFilteredRecords(),
        handleEdit,
        handleDelete
      );
    });

  historyCategoryFilter.addEventListener("change", (e) => {
    state.categoryFilter = e.target.value;

    AppUI.renderHistory(
      getFilteredRecords(),
      handleEdit,
      handleDelete
    );
  });

  document
    .querySelectorAll("#timeFilterGroup .pill-btn")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        document
          .querySelectorAll("#timeFilterGroup .pill-btn")
          .forEach((b) => b.classList.remove("active"));

        btn.classList.add("active");
        state.timeFilter = btn.dataset.time;
        if (state.timeFilter !== "ALL") {
          state.historyFromDate = ""; state.historyToDate = "";
          document.getElementById("historyFromDate").value = "";
          document.getElementById("historyToDate").value = "";
        }

        AppUI.renderHistory(
          getFilteredRecords(),
          handleEdit,
          handleDelete
        );
      });
    });

  ["historyFromDate", "historyToDate"].forEach((id) => {
    document.getElementById(id).addEventListener("change", (e) => {
      state[id === "historyFromDate" ? "historyFromDate" : "historyToDate"] = e.target.value;
      if (state.historyFromDate && state.historyToDate && state.historyFromDate > state.historyToDate) {
        showToast("From date cannot be after To date");
        e.target.value = "";
        state[id === "historyFromDate" ? "historyFromDate" : "historyToDate"] = "";
      }
      state.timeFilter = "ALL";
      document.querySelectorAll("#timeFilterGroup .pill-btn").forEach((b) => b.classList.toggle("active", b.dataset.time === "ALL"));
      AppUI.renderHistory(getFilteredRecords(), handleEdit, handleDelete);
    });
  });

  document.getElementById("historyDateClearBtn").addEventListener("click", () => {
    state.historyFromDate = ""; state.historyToDate = "";
    document.getElementById("historyFromDate").value = "";
    document.getElementById("historyToDate").value = "";
    AppUI.renderHistory(getFilteredRecords(), handleEdit, handleDelete);
  });

  document.getElementById("exportFilteredCsvBtn").addEventListener("click", () => {
    const rows = getFilteredRecords();
    if (!rows.length) { showToast("No matching records to export"); return; }
    AppStorage.exportCSV(rows);
    showToast("Filtered CSV exported");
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
