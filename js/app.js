const STORAGE_KEYS = {
  EXPENSES: "ak_expense_tracker_items_v1",
  BUDGET: "ak_expense_tracker_budget_v1"
};

const CATEGORIES = ["خوراک", "سفر", "بلز", "شاپنگ", "کاروبار", "دیگر"];

let state = {
  expenses: [],
  budget: 0,
  editingId: null,
  filterCategory: "ALL",
  searchQuery: ""
};

// DOM عناصر
const els = {
  totalBudgetDisplay: document.getElementById("totalBudgetDisplay"),
  totalExpenseDisplay: document.getElementById("totalExpenseDisplay"),
  remainingBalanceDisplay: document.getElementById("remainingBalanceDisplay"),
  balanceCard: document.querySelector(".card-balance"),
  budgetStatusText: document.getElementById("budgetStatusText"),
  budgetPercentText: document.getElementById("budgetPercentText"),
  budgetProgressFill: document.getElementById("budgetProgressFill"),

  expenseForm: document.getElementById("expenseForm"),
  titleInput: document.getElementById("titleInput"),
  amountInput: document.getElementById("amountInput"),
  categoryInput: document.getElementById("categoryInput"),
  dateInput: document.getElementById("dateInput"),
  submitExpenseBtn: document.getElementById("submitExpenseBtn"),
  cancelEditBtn: document.getElementById("cancelEditBtn"),

  categoryFilter: document.getElementById("categoryFilter"),
  searchInput: document.getElementById("searchInput"),
  expenseList: document.getElementById("expenseList"),
  itemCountBadge: document.getElementById("itemCountBadge"),
  emptyState: document.getElementById("emptyState"),
  categoryBreakdown: document.getElementById("categoryBreakdown"),

  openBudgetBtn: document.getElementById("openBudgetBtn"),
  resetDataBtn: document.getElementById("resetDataBtn"),
  budgetModal: document.getElementById("budgetModal"),
  budgetInput: document.getElementById("budgetInput"),
  closeBudgetBtn: document.getElementById("closeBudgetBtn"),
  saveBudgetBtn: document.getElementById("saveBudgetBtn"),
  toast: document.getElementById("toast")
};

let toastTimer = null;

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2400);
}

function formatMoney(num) {
  const safeNum = Number(num) || 0;
  return `Rs. ${safeNum.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

function getTodayDateString() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now - offset).toISOString().split("T")[0];
}

function loadFromStorage() {
  try {
    const savedExpenses = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXPENSES));
    const savedBudget = Number(localStorage.getItem(STORAGE_KEYS.BUDGET));
    state.expenses = Array.isArray(savedExpenses) ? savedExpenses : [];
    state.budget = Number.isFinite(savedBudget) && savedBudget >= 0 ? savedBudget : 0;
  } catch (err) {
    state.expenses = [];
    state.budget = 0;
  }
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(state.expenses));
  localStorage.setItem(STORAGE_KEYS.BUDGET, String(state.budget));
}

function resetFormMode() {
  state.editingId = null;
  els.expenseForm.reset();
  els.dateInput.value = getTodayDateString();
  els.submitExpenseBtn.textContent = "+ خرچ محفوظ کریں";
  els.cancelEditBtn.classList.add("hidden");
}

function renderSummary() {
  const totalExpense = state.expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const remaining = state.budget - totalExpense;

  els.totalBudgetDisplay.textContent = formatMoney(state.budget);
  els.totalExpenseDisplay.textContent = formatMoney(totalExpense);
  els.remainingBalanceDisplay.textContent = formatMoney(remaining);

  els.balanceCard.classList.toggle("over-budget", remaining < 0);

  let percent = 0;
  if (state.budget > 0) {
    percent = Math.round((totalExpense / state.budget) * 100);
  }

  const barWidth = Math.min(Math.max(percent, 0), 100);
  els.budgetProgressFill.style.width = `${barWidth}%`;
  els.budgetPercentText.textContent = `${percent}%`;

  els.budgetProgressFill.classList.remove("warning", "danger");
  if (state.budget <= 0) {
    els.budgetStatusText.textContent = "ماہانہ بجٹ ابھی سیٹ نہیں کیا گیا";
  } else if (percent >= 100) {
    els.budgetProgressFill.classList.add("danger");
    els.budgetStatusText.textContent = "خبردار! بجٹ کی حد مکمل ہو چکی ہے";
  } else if (percent >= 80) {
    els.budgetProgressFill.classList.add("warning");
    els.budgetStatusText.textContent = "بجٹ کے اختتام کے قریب پہنچ رہے ہیں";
  } else {
    els.budgetStatusText.textContent = "بجٹ کنٹرول میں ہے";
  }
}

function getFilteredExpenses() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.expenses.filter((item) => {
    const matchesCategory =
      state.filterCategory === "ALL" || item.category === state.filterCategory;
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });
}

function renderExpenseList() {
  const filtered = getFilteredExpenses();
  els.itemCountBadge.textContent = `${filtered.length} اندراجات`;
  els.expenseList.innerHTML = "";

  if (filtered.length === 0) {
    els.emptyState.classList.remove("hidden");
    return;
  }

  els.emptyState.classList.add("hidden");

  filtered.forEach((item) => {
    const li = document.createElement("li");
    li.className = "expense-item";

    const mainDiv = document.createElement("div");
    mainDiv.className = "expense-main";

    const titleEl = document.createElement("span");
    titleEl.className = "expense-title";
    titleEl.textContent = item.title;

    const metaEl = document.createElement("span");
    metaEl.className = "expense-meta";
    metaEl.textContent = `${item.category} • ${item.date}`;

    mainDiv.append(titleEl, metaEl);

    const sideDiv = document.createElement("div");
    sideDiv.className = "expense-side";

    const amountEl = document.createElement("span");
    amountEl.className = "expense-amount";
    amountEl.setAttribute("dir", "ltr");
    amountEl.textContent = `- ${formatMoney(item.amount)}`;

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "icon-btn";
    editBtn.textContent = "ایڈٹ";
    editBtn.addEventListener("click", () => startEditExpense(item.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "icon-btn delete";
    delBtn.textContent = "حذف";
    delBtn.addEventListener("click", () => deleteExpense(item.id));

    sideDiv.append(amountEl, editBtn, delBtn);
    li.append(mainDiv, sideDiv);
    els.expenseList.appendChild(li);
  });
}

function renderCategoryBreakdown() {
  const totalExpense = state.expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  els.categoryBreakdown.innerHTML = "";

  CATEGORIES.forEach((cat) => {
    const catTotal = state.expenses
      .filter((item) => item.category === cat)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const pct = totalExpense > 0 ? Math.round((catTotal / totalExpense) * 100) : 0;

    const row = document.createElement("div");
    row.className = "breakdown-row";

    const info = document.createElement("div");
    info.className = "breakdown-info";

    const nameSpan = document.createElement("span");
    nameSpan.textContent = cat;

    const valSpan = document.createElement("span");
    valSpan.setAttribute("dir", "ltr");
    valSpan.textContent = `${formatMoney(catTotal)} (${pct}%)`;

    info.append(nameSpan, valSpan);

    const bar = document.createElement("div");
    bar.className = "breakdown-bar";

    const fill = document.createElement("div");
    fill.className = "breakdown-fill";
    fill.style.width = `${pct}%`;

    bar.appendChild(fill);
    row.append(info, bar);
    els.categoryBreakdown.appendChild(row);
  });
}

function renderAll() {
  renderSummary();
  renderExpenseList();
  renderCategoryBreakdown();
}

function startEditExpense(id) {
  const target = state.expenses.find((item) => item.id === id);
  if (!target) return;

  state.editingId = id;
  els.titleInput.value = target.title;
  els.amountInput.value = target.amount;
  els.categoryInput.value = target.category;
  els.dateInput.value = target.date;

  els.submitExpenseBtn.textContent = "تبدیلی محفوظ کریں";
  els.cancelEditBtn.classList.remove("hidden");
  els.titleInput.focus();
}

function deleteExpense(id) {
  state.expenses = state.expenses.filter((item) => item.id !== id);
  if (state.editingId === id) {
    resetFormMode();
  }
  saveToStorage();
  renderAll();
  showToast("خرچ حذف کر دیا گیا");
}

els.expenseForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const title = els.titleInput.value.trim();
  const amount = Number(els.amountInput.value);
  const category = els.categoryInput.value;
  const date = els.dateInput.value || getTodayDateString();

  if (!title || !Number.isFinite(amount) || amount <= 0) {
    showToast("براہ کرم درست تفصیل اور رقم درج کریں");
    return;
  }

  if (state.editingId) {
    state.expenses = state.expenses.map((item) =>
      item.id === state.editingId ? { ...item, title, amount, category, date } : item
    );
    showToast("خرچ اپڈیٹ ہو گیا");
  } else {
    const newItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      amount,
      category,
      date
    };
    state.expenses.unshift(newItem);
    showToast("نیا خرچ محفوظ ہو گیا");
  }

  saveToStorage();
  resetFormMode();
  renderAll();
});

els.cancelEditBtn.addEventListener("click", () => {
  resetFormMode();
  showToast("ایڈٹ منسوخ کر دیا گیا");
});

els.categoryFilter.addEventListener("change", (e) => {
  state.filterCategory = e.target.value;
  renderExpenseList();
});

els.searchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderExpenseList();
});

els.openBudgetBtn.addEventListener("click", () => {
  els.budgetInput.value = state.budget > 0 ? state.budget : "";
  els.budgetModal.classList.remove("hidden");
  els.budgetInput.focus();
});

els.closeBudgetBtn.addEventListener("click", () => {
  els.budgetModal.classList.add("hidden");
});

els.saveBudgetBtn.addEventListener("click", () => {
  const val = Number(els.budgetInput.value);
  if (!Number.isFinite(val) || val < 0) {
    showToast("براہ کرم درست بجٹ رقم درج کریں");
    return;
  }
  state.budget = val;
  saveToStorage();
  renderSummary();
  els.budgetModal.classList.add("hidden");
  showToast("ماہانہ بجٹ سیو ہو گیا");
});

els.resetDataBtn.addEventListener("click", () => {
  const confirmed = confirm("کیا آپ واقعی تمام اخراجات اور بجٹ ڈیٹا صاف کرنا چاہتے ہیں؟");
  if (!confirmed) return;

  state.expenses = [];
  state.budget = 0;
  resetFormMode();
  saveToStorage();
  renderAll();
  showToast("تمام ڈیٹا ری سیٹ کر دیا گیا");
});

// ایپ کا آغاز
loadFromStorage();
els.dateInput.value = getTodayDateString();
renderAll();
