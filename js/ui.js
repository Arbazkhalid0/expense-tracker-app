const AppUI = (() => {
  const CAT_ICONS = {
    "خوراک": "🍽️",
    "سفر": "🚕",
    "بلز": "⚡",
    "شاپنگ": "🛍️",
    "کاروبار": "💼",
    "دیگر": "📦"
  };

  const CATEGORIES = ["خوراک", "سفر", "بلز", "شاپنگ", "کاروبار", "دیگر"];

  function formatRs(val) {
    const num = Number(val) || 0;
    return `Rs. ${num.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
  }

  function getTodayISO() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now - offset).toISOString().split("T")[0];
  }

  function createExpenseRow(item, onEdit, onDelete) {
    const li = document.createElement("li");
    li.className = "tx-item";

    const left = document.createElement("div");
    left.className = "tx-left";

    const icon = document.createElement("div");
    icon.className = "tx-badge-icon";
    icon.textContent = CAT_ICONS[item.category] || "📦";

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
    amount.className = "tx-amount";
    amount.setAttribute("dir", "ltr");
    amount.textContent = `- ${formatRs(item.amount)}`;

    const actions = document.createElement("div");
    actions.className = "tx-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "mini-action";
    editBtn.textContent = "ایڈٹ";
    editBtn.addEventListener("click", () => onEdit(item.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-action del";
    delBtn.textContent = "حذف";
    delBtn.addEventListener("click", () => onDelete(item.id));

    actions.append(editBtn, delBtn);
    right.append(amount, actions);
    li.append(left, right);
    return li;
  }

  function renderHome(expenses, budget, onEdit, onDelete) {
    const todayStr = getTodayISO();
    const totalExpense = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
    const todayExpense = expenses
      .filter((x) => x.date === todayStr)
      .reduce((s, x) => s + Number(x.amount || 0), 0);

    const balance = budget - totalExpense;

    const heroBalance = document.getElementById("heroBalance");
    heroBalance.textContent = formatRs(balance);
    heroBalance.classList.toggle("negative", balance < 0);

    document.getElementById("budgetBadge").textContent = `بجٹ: ${formatRs(budget)}`;
    document.getElementById("homeTotalExpense").textContent = formatRs(totalExpense);
    document.getElementById("homeTodayExpense").textContent = formatRs(todayExpense);

    const pct = budget > 0 ? Math.round((totalExpense / budget) * 100) : 0;
    const fill = document.getElementById("heroProgressBar");
    fill.style.width = `${Math.min(Math.max(pct, 0), 100)}%`;
    fill.classList.remove("warn", "over");

    const alertText = document.getElementById("budgetAlertText");
    if (budget <= 0) {
      alertText.textContent = "اوپر سے ماہانہ بجٹ مقرر کریں";
    } else if (pct >= 100) {
      fill.classList.add("over");
      alertText.textContent = "خبردار! ماہانہ بجٹ مکمل ہو گیا";
    } else if (pct >= 80) {
      fill.classList.add("warn");
      alertText.textContent = "بجٹ کے اختتام کے قریب ہیں";
    } else {
      alertText.textContent = "بجٹ کنٹرول میں ہے";
    }
    document.getElementById("budgetPercentLabel").textContent = `${pct}%`;

    const recentList = document.getElementById("recentExpenseList");
    const homeEmpty = document.getElementById("homeEmptyState");
    recentList.innerHTML = "";

    const recentItems = expenses.slice(0, 5);
    if (recentItems.length === 0) {
      homeEmpty.classList.remove("hidden");
    } else {
      homeEmpty.classList.add("hidden");
      recentItems.forEach((item) => {
        recentList.appendChild(createExpenseRow(item, onEdit, onDelete));
      });
    }
  }

  function renderHistory(filteredItems, onEdit, onDelete) {
    const list = document.getElementById("fullExpenseList");
    const empty = document.getElementById("historyEmptyState");
    const totalChip = document.getElementById("filteredTotalBadge");

    const sum = filteredItems.reduce((s, x) => s + Number(x.amount || 0), 0);
    totalChip.textContent = formatRs(sum);

    list.innerHTML = "";
    if (filteredItems.length === 0) {
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");
    filteredItems.forEach((item) => {
      list.appendChild(createExpenseRow(item, onEdit, onDelete));
    });
  }

  function renderAnalytics(expenses) {
    const totalEntries = expenses.length;
    document.getElementById("totalEntriesVal").textContent = String(totalEntries);

    let maxItem = null;
    expenses.forEach((item) => {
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

    const totalExpense = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
    const wrap = document.getElementById("analyticsBreakdown");
    wrap.innerHTML = "";

    CATEGORIES.forEach((cat) => {
      const catSum = expenses
        .filter((x) => x.category === cat)
        .reduce((s, x) => s + Number(x.amount || 0), 0);
      const pct = totalExpense > 0 ? Math.round((catSum / totalExpense) * 100) : 0;

      const row = document.createElement("div");
      row.className = "bd-row";

      const top = document.createElement("div");
      top.className = "bd-top";

      const label = document.createElement("span");
      label.textContent = `${CAT_ICONS[cat]} ${cat}`;

      const val = document.createElement("span");
      val.setAttribute("dir", "ltr");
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
  }

  return {
    getTodayISO,
    renderHome,
    renderHistory,
    renderAnalytics
  };
})();
