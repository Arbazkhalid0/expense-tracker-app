const AppStorage = (() => {
  const KEYS = {
    EXPENSES: "ak_khata_expenses_en_v1",
    BUDGET: "ak_khata_budget_en_v1"
  };

  function loadData() {
    try {
      const rawExpenses = JSON.parse(localStorage.getItem(KEYS.EXPENSES));
      const rawBudget = Number(localStorage.getItem(KEYS.BUDGET));
      return {
        expenses: Array.isArray(rawExpenses) ? rawExpenses : [],
        budget: Number.isFinite(rawBudget) && rawBudget >= 0 ? rawBudget : 0
      };
    } catch (e) {
      return { expenses: [], budget: 0 };
    }
  }

  function saveData(expenses, budget) {
    localStorage.setItem(KEYS.EXPENSES, JSON.stringify(expenses));
    localStorage.setItem(KEYS.BUDGET, String(budget));
  }

  function exportJSON(expenses, budget) {
    const payload = {
      app: "My Khata Expense App",
      exportedAt: new Date().toISOString(),
      budget,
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
            budget: Number(parsed.budget) >= 0 ? Number(parsed.budget) : 0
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
    parseBackupFile
  };
})();
