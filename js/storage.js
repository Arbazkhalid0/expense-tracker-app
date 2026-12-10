const AppStorage = (() => {
  const KEYS = {
    EXPENSES: "ak_khata_expenses_en_v2",
    BUDGET: "ak_khata_budget_en_v2",
    CATEGORIES: "ak_khata_categories_en_v2"
  };

  const DEFAULT_CATEGORIES = ["Food", "Travel", "Bills", "Shopping", "Business", "Income", "Other"];

  function loadData() {
    try {
      const rawExpenses = JSON.parse(localStorage.getItem(KEYS.EXPENSES));
      const rawBudget = Number(localStorage.getItem(KEYS.BUDGET));
      const rawCats = JSON.parse(localStorage.getItem(KEYS.CATEGORIES));

      const categories = Array.isArray(rawCats) && rawCats.length > 0
        ? Array.from(new Set([...rawCats]))
        : [...DEFAULT_CATEGORIES];

      return {
        expenses: Array.isArray(rawExpenses) ? rawExpenses : [],
        budget: Number.isFinite(rawBudget) && rawBudget >= 0 ? rawBudget : 0,
        categories
      };
    } catch (e) {
      return {
        expenses: [],
        budget: 0,
        categories: [...DEFAULT_CATEGORIES]
      };
    }
  }

  function saveData(expenses, budget, categories) {
    localStorage.setItem(KEYS.EXPENSES, JSON.stringify(expenses));
    localStorage.setItem(KEYS.BUDGET, String(budget));
    localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(categories));
  }

  function exportJSON(expenses, budget, categories) {
    const payload = {
      app: "My Khata Expense App",
      exportedAt: new Date().toISOString(),
      budget,
      categories,
      expenses
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `khata-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCSV(expenses) {
    const headers = ["Date", "Type", "Category", "Title", "Amount", "Note"];
    const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;

    const rows = expenses.map((item) => [
      item.date,
      item.type || "expense",
      item.category,
      item.title,
      item.amount,
      item.note || ""
    ].map(escapeCell).join(","));

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `khata-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function parseBackupFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.expenses)) {
            reject(new Error("Invalid backup file"));
            return;
          }
          resolve({
            expenses: parsed.expenses,
            budget: Number(parsed.budget) >= 0 ? Number(parsed.budget) : 0,
            categories: Array.isArray(parsed.categories) && parsed.categories.length > 0
              ? parsed.categories
              : [...DEFAULT_CATEGORIES]
          });
        } catch (err) {
          reject(new Error("Could not read backup file"));
        }
      };
      reader.onerror = () => reject(new Error("Failed to load file"));
      reader.readAsText(file);
    });
  }

  return {
    loadData,
    saveData,
    exportJSON,
    exportCSV,
    parseBackupFile
  };
})();
