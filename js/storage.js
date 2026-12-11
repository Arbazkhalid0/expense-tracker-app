const AppStorage = (() => {
  const KEYS = {
    EXPENSES: "ak_khata_expenses_en_v2",
    BUDGET: "ak_khata_budget_en_v2",
    CATEGORIES: "ak_khata_categories_en_v2"
  };

  const DEFAULT_CATEGORIES = ["Food", "Travel", "Bills", "Shopping", "Business", "Income", "Other"];

  function normalizeCategories(value) {
    const source = Array.isArray(value) ? value : DEFAULT_CATEGORIES;
    const cleaned = source
      .filter((item) => typeof item === "string")
      .map((item) => item.trim().slice(0, 40))
      .filter(Boolean);
    const unique = [];
    const seen = new Set();
    [...DEFAULT_CATEGORIES, ...cleaned].forEach((name) => {
      const key = name.toLocaleLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(name);
      }
    });
    return unique;
  }

  function isValidISODate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function normalizeRecords(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      const amount = Number(item.amount);
      return Number.isFinite(amount) && amount > 0 && amount <= 1e15 &&
        typeof item.title === "string" && item.title.trim().length > 0 &&
        typeof item.category === "string" && item.category.trim().length > 0 &&
        isValidISODate(item.date);
    }).map((item) => ({
      id: String(item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
      amount: Number(item.amount),
      title: item.title.trim().slice(0, 120),
      category: item.category.trim().slice(0, 40),
      date: item.date,
      note: typeof item.note === "string" ? item.note.slice(0, 500) : "",
      type: item.type === "income" ? "income" : "expense"
    }));
  }

  function loadData() {
    try {
      const rawExpenses = JSON.parse(localStorage.getItem(KEYS.EXPENSES) || "[]");
      const rawBudget = Number(localStorage.getItem(KEYS.BUDGET) || 0);
      const rawCats = JSON.parse(localStorage.getItem(KEYS.CATEGORIES) || "null");
      return {
        expenses: normalizeRecords(rawExpenses),
        budget: Number.isFinite(rawBudget) && rawBudget >= 0 ? rawBudget : 0,
        categories: normalizeCategories(rawCats)
      };
    } catch (error) {
      console.error("My Khata: saved data could not be read safely.", error);
      return { expenses: [], budget: 0, categories: [...DEFAULT_CATEGORIES] };
    }
  }

  function saveData(expenses, budget, categories) {
    try {
      const safeExpenses = normalizeRecords(expenses);
      const safeBudget = Number(budget);
      const safeCategories = normalizeCategories(categories);
      if (!Number.isFinite(safeBudget) || safeBudget < 0) {
        throw new Error("Invalid budget value.");
      }
      localStorage.setItem(KEYS.EXPENSES, JSON.stringify(safeExpenses));
      localStorage.setItem(KEYS.BUDGET, String(safeBudget));
      localStorage.setItem(KEYS.CATEGORIES, JSON.stringify(safeCategories));
      return true;
    } catch (error) {
      console.error("My Khata: could not save data.", error);
      return false;
    }
  }

  function downloadBlob(content, mimeType, filename) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON(expenses, budget, categories) {
    const payload = {
      app: "My Khata Expense App",
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      budget: Number(budget) || 0,
      categories: normalizeCategories(categories),
      expenses: normalizeRecords(expenses)
    };
    downloadBlob(JSON.stringify(payload, null, 2), "application/json", `khata-backup-${new Date().toISOString().slice(0, 10)}.json`);
  }

  function exportCSV(expenses) {
    const headers = ["Date", "Type", "Category", "Title", "Amount", "Note"];
    const escapeCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const safeExpenses = normalizeRecords(expenses);
    const rows = safeExpenses.map((item) => [
      item.date, item.type, item.category, item.title, item.amount, item.note
    ].map(escapeCell).join(","));
    // UTF-8 BOM improves compatibility with spreadsheet apps.
    downloadBlob("\uFEFF" + [headers.join(","), ...rows].join("\r\n"), "text/csv;charset=utf-8;", `khata-report-${new Date().toISOString().slice(0, 10)}.csv`);
  }

  function parseBackupFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || file.size > 10 * 1024 * 1024) {
        reject(new Error("Backup file is missing or larger than 10 MB."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.expenses)) {
            throw new Error("This file is not a valid My Khata backup.");
          }
          const safeBudget = Number(parsed.budget ?? 0);
          if (!Number.isFinite(safeBudget) || safeBudget < 0) {
            throw new Error("The backup contains an invalid budget.");
          }
          const validRecords = normalizeRecords(parsed.expenses);
          if (validRecords.length !== parsed.expenses.length) {
            throw new Error("The backup contains invalid transactions. No data was imported.");
          }
          resolve({
            expenses: validRecords,
            budget: safeBudget,
            categories: normalizeCategories(parsed.categories)
          });
        } catch (error) {
          reject(error instanceof SyntaxError ? new Error("Could not read backup file.") : error);
        }
      };
      reader.onerror = () => reject(new Error("Failed to load backup file."));
      reader.readAsText(file);
    });
  }

  return { loadData, saveData, exportJSON, exportCSV, parseBackupFile };
})();
