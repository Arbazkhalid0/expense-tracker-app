(() => {
  const SCREEN_TITLES = {
    home: "میرا کھاتہ",
    history: "مکمل کھاتہ",
    analytics: "اخراجات کی رپورٹ",
    settings: "سیٹنگز اور بیک اپ"
  };

  let state = {
    expenses: [],
    budget: 0,
    activeScreen: "home",
    editingId: null,
    timeFilter: "ALL",
    categoryFilter: "ALL",
    searchQuery: ""
  };

  const sheetBackdrop = document.getElementById("entrySheetBackdrop");
  const expenseForm = document.getElementById("expenseForm");
  const sheetTitle = document.getElementById("sheetTitle");
  const amountInput = document.getElementById("amountInput");
  const titleInput = document.getElementById("titleInput");
  const categoryInput = document.getElementById("categoryInput");
  const dateInput = document.getElementById("dateInput");
  const noteInput = document.getElementById("noteInput");
  const settingsBudgetInput = document.getElementById("settingsBudgetInput");
  const toastEl = document.getElementById("toast");

  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2300);
  }

  function switchScreen(screenName) {
    state.activeScreen = screenName;
    document.getElementById("screenTitle").textContent = SCREEN_TITLES[screenName] || "میرا کھاتہ";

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

  function openEntrySheet(presetCategory = null, editItem = null) {
    if (editItem) {
      state.editingId = editItem.id;
      sheetTitle.textContent = "خرچ میں ترمیم کریں";
      amountInput.value = editItem.amount;
      titleInput.value = editItem.title;
      categoryInput.value = editItem.category;
      dateInput.value = editItem.date;
      noteInput.value = editItem.note || "";
    } else {
      state.editingId = null;
      sheetTitle.textContent = "نیا خرچ درج کریں";
      expenseForm.reset();
      dateInput.value = AppUI.getTodayISO();
      if (presetCategory) {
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

  function getFilteredExpenses() {
    const todayStr = AppUI.getTodayISO();
    const now = new Date();
    const q = state.searchQuery.trim().toLowerCase();

    return state.expenses.filter((item) => {
      if (state.categoryFilter !== "ALL" && item.category !== state.categoryFilter) {
        return false;
      }

      if (state.timeFilter === "TODAY" && item.date !== todayStr) {
        return false;
      }

      if (state.timeFilter === "WEEK") {
        const itemDate = new Date(item.date);
        const diffDays = (now - itemDate) / (1000 * 60 * 60 * 24);
        if (diffDays > 7 || diffDays < -1) return false;
      }

      if (state.timeFilter === "MONTH") {
        if (!item.date.startsWith(todayStr.slice(0, 7))) return false;
      }

      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchNote = (item.note || "").toLowerCase().includes(q);
        const matchAmount = String(item.amount).includes(q);
        if (!matchTitle && !matchNote && !matchAmount) return false;
      }

      return true;
    });
  }

  function handleEdit(id) {
    const target = state.expenses.find((x) => x.id === id);
    if (target) openEntrySheet(null, target);
  }

  function handleDelete(id) {
    state.expenses = state.expenses.filter((x) => x.id !== id);
    AppStorage.saveData(state.expenses, state.budget);
    refreshApp();
    showToast("خرچ حذف کر دیا گیا");
  }

  function refreshApp() {
    AppUI.renderHome(state.expenses, state.budget, handleEdit, handleDelete);
    AppUI.renderHistory(getFilteredExpenses(), handleEdit, handleDelete);
    AppUI.renderAnalytics(state.expenses);
  }

  // نیویگیشن بٹنز
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchScreen(btn.dataset.screen));
  });

  document.getElementById("seeAllBtn").addEventListener("click", () => switchScreen("history"));
  document.getElementById("quickBudgetBtn").addEventListener("click", () => switchScreen("settings"));

  // پلس بٹن اور فوری کیٹیگریز
  document.getElementById("fabAddBtn").addEventListener("click", () => openEntrySheet());
  document.querySelectorAll(".quick-cat-btn").forEach((btn) => {
    btn.addEventListener("click", () => openEntrySheet(btn.dataset.quickCat));
  });

  document.getElementById("closeSheetBtn").addEventListener("click", closeEntrySheet);
  sheetBackdrop.addEventListener("click", (e) => {
    if (e.target === sheetBackdrop) closeEntrySheet();
  });

  // خرچ محفوظ کرنا
  expenseForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const amount = Number(amountInput.value);
    const title = titleInput.value.trim();
    const category = categoryInput.value;
    const date = dateInput.value || AppUI.getTodayISO();
    const note = noteInput.value.trim();

    if (!title || !Number.isFinite(amount) || amount <= 0) {
      showToast("درست رقم اور تفصیل لکھیں");
      return;
    }

    if (state.editingId) {
      state.expenses = state.expenses.map((item) =>
        item.id === state.editingId ? { ...item, amount, title, category, date, note } : item
      );
      showToast("تبدیلی محفوظ ہو گئی");
    } else {
      state.expenses.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        amount,
        title,
        category,
        date,
        note
      });
      showToast("نیا خرچ درج ہو گیا");
    }

    AppStorage.saveData(state.expenses, state.budget);
    closeEntrySheet();
    refreshApp();
  });

  // ہسٹری فلٹرز
  document.getElementById("historySearchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    AppUI.renderHistory(getFilteredExpenses(), handleEdit, handleDelete);
  });

  document.getElementById("historyCategoryFilter").addEventListener("change", (e) => {
    state.categoryFilter = e.target.value;
    AppUI.renderHistory(getFilteredExpenses(), handleEdit, handleDelete);
  });

  document.querySelectorAll("#timeFilterGroup .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#timeFilterGroup .pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.timeFilter = btn.dataset.time;
      AppUI.renderHistory(getFilteredExpenses(), handleEdit, handleDelete);
    });
  });

  // سیٹنگز اور بیک اپ
  document.getElementById("settingsSaveBudgetBtn").addEventListener("click", () => {
    const val = Number(settingsBudgetInput.value);
    if (!Number.isFinite(val) || val < 0) {
      showToast("درست بجٹ رقم درج کریں");
      return;
    }
    state.budget = val;
    AppStorage.saveData(state.expenses, state.budget);
    refreshApp();
    showToast("ماہانہ بجٹ محفوظ ہو گیا");
  });

  document.getElementById("exportBackupBtn").addEventListener("click", () => {
    AppStorage.exportJSON(state.expenses, state.budget);
    showToast("بیک اپ فائل ڈاؤن لوڈ ہو گئی");
  });

  document.getElementById("importBackupInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const restored = await AppStorage.parseBackupFile(file);
      state.expenses = restored.expenses;
      state.budget = restored.budget;
      AppStorage.saveData(state.expenses, state.budget);
      refreshApp();
      showToast("بیک اپ کامیابی سے لوڈ ہو گیا");
    } catch (err) {
      showToast(err.message || "بیک اپ لوڈ نہیں ہو سکا");
    }
    e.target.value = "";
  });

  document.getElementById("clearAllDataBtn").addEventListener("click", () => {
    if (!confirm("کیا آپ واقعی تمام ریکارڈ اور بجٹ حذف کرنا چاہتے ہیں؟")) return;
    state.expenses = [];
    state.budget = 0;
    AppStorage.saveData(state.expenses, state.budget);
    refreshApp();
    showToast("تمام ڈیٹا صاف کر دیا گیا");
  });

  // آغاز
  const saved = AppStorage.loadData();
  state.expenses = saved.expenses;
  state.budget = saved.budget;
  document.getElementById("todayDateLabel").textContent = AppUI.getTodayISO();
  refreshApp();
})();
