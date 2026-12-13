const AppStorage = (() => {
  const LEGACY_KEYS = {
    EXPENSES: "ak_khata_expenses_en_v2",
    BUDGET: "ak_khata_budget_en_v2",
    CATEGORIES: "ak_khata_categories_en_v2"
  };

  const DEFAULT_KEYS = {
    EXPENSES: "mykhata_default_expenses_v3",
    BUDGET: "mykhata_default_budget_v3",
    CATEGORIES: "mykhata_default_categories_v3"
  };

  function getStorageKeys() {
    const khataId = getActiveKhataId();
    if (!khataId) return DEFAULT_KEYS;
    const safeId = String(khataId).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
    return {
      EXPENSES: `mykhata_${safeId}_expenses_v3`,
      BUDGET: `mykhata_${safeId}_budget_v3`,
      CATEGORIES: `mykhata_${safeId}_categories_v3`
    };
  }

  function migrateLegacyStorage(keys) {
    const marker = "mykhata_legacy_global_storage_migrated_v3";
    if (localStorage.getItem(marker)) return;
    // Import old global data once into the currently active Khata only.
    // It is deliberately never copied into every Khata, preventing cross-Khata leakage.
    Object.keys(LEGACY_KEYS).forEach((name) => {
      const target = keys[name];
      if (localStorage.getItem(target) === null) {
        const legacy = localStorage.getItem(LEGACY_KEYS[name]);
        if (legacy !== null) localStorage.setItem(target, legacy);
      }
    });
    localStorage.setItem(marker, "1");
  }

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

  function getActiveKhataId() {
    if (!window.AppCoreReady || !window.AppKhataContext) return null;
    const ctx = AppKhataContext.getContext();
    return ctx && ctx.valid ? ctx.khataId : null;
  }

  function syncToCoreDatabase(expenses, budget, categories) {
    const khataId = getActiveKhataId();
    if (!khataId || !window.AppRepositories || !window.AppModels || !window.AppUtils) return true;

    try {
      const txRepo = AppRepositories.forKhata("transactions", khataId);
      const existingTx = txRepo.findAll();
      const existingLegacy = new Map(existingTx
        .filter((rec) => rec.metadata && rec.metadata.legacyId)
        .map((rec) => [String(rec.metadata.legacyId), rec]));
      const wantedIds = new Set(expenses.map((item) => String(item.id)));
      const user = AppKhataContext.getCurrentUser();
      const createdBy = user ? user.id : null;

      // Only reconcile records created by this legacy expense interface.
      // Loans, transfers and other transaction records remain untouched.
      existingLegacy.forEach((rec, legacyId) => {
        if (!wantedIds.has(legacyId)) txRepo.remove(rec.id);
      });

      expenses.forEach((item) => {
        const payload = AppModels.createTransaction({
          khataId,
          createdBy,
          type: item.type === "income" ? "income" : "expense",
          amountMinor: AppUtils.toMinorUnits(item.amount),
          currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR",
          date: item.date,
          title: item.title,
          description: item.note || "",
          notes: item.note || "",
          metadata: { legacyId: String(item.id), categoryName: item.category, source: "legacy-expense-ui" }
        });
        const existing = existingLegacy.get(String(item.id));
        if (existing) {
          txRepo.update(existing.id, Object.assign({}, payload, { id: existing.id, khataId }));
        } else {
          payload.id = String(item.id);
          txRepo.insert(payload);
        }
      });

      if (window.AppState && typeof AppState.set === "function") {
        AppState.set("finance.transactions", txRepo.findAll());
        AppState.set("finance.categories", normalizeCategories(categories));
      }
      return true;
    } catch (err) {
      console.warn("Core DB sync warning:", err);
      return false;
    }
  }

  function loadFromCoreIfEmpty(khataId) {
    if (!khataId || !window.AppRepositories || !window.AppUtils) return null;
    const txRepo = AppRepositories.forKhata("transactions", khataId);
    // Never import every Core transaction into the legacy expense screen.
    // Only rows explicitly owned by this screen are part of this collection.
    const coreTx = txRepo.findAll().filter((tx) =>
      tx && tx.metadata && (tx.metadata.source === "legacy-expense-ui" || tx.metadata.legacyId)
    );
    if (!Array.isArray(coreTx) || coreTx.length === 0) return null;

    return normalizeRecords(coreTx.map((tx) => ({
      id: tx.id,
      amount: typeof tx.amountMinor === "number" ? AppUtils.fromMinorUnits(tx.amountMinor) : Number(tx.amount || 0),
      title: tx.title || tx.description || "Record",
      category: (tx.metadata && tx.metadata.categoryName) || (tx.type === "income" ? "Income" : "Other"),
      date: tx.date,
      note: tx.notes || tx.description || "",
      type: tx.type === "income" ? "income" : "expense"
    })));
  }

  function getCoreInitializedKey(khataId) {
    const safeId = String(khataId || "default").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
    return `mykhata_${safeId}_core_expenses_initialized_v1`;
  }

  function loadData() {
    try {
      const keys = getStorageKeys();
      migrateLegacyStorage(keys);
      const storedExpenses = localStorage.getItem(keys.EXPENSES);
      const rawExpenses = JSON.parse(storedExpenses || "[]");
      const rawBudget = Number(localStorage.getItem(keys.BUDGET) || 0);
      const rawCats = JSON.parse(localStorage.getItem(keys.CATEGORIES) || "null");
      let expenses = normalizeRecords(rawExpenses);
      const budget = Number.isFinite(rawBudget) && rawBudget >= 0 ? rawBudget : 0;
      const categories = normalizeCategories(rawCats);
      const khataId = getActiveKhataId();

      if (khataId && window.AppRepositories && window.AppUtils) {
        const initializedKey = getCoreInitializedKey(khataId);
        const initialized = localStorage.getItem(initializedKey) === "1";
        const coreRecords = loadFromCoreIfEmpty(khataId);

        if (initialized) {
          // Core is the source of truth after the first successful migration.
          expenses = coreRecords || [];
          localStorage.setItem(keys.EXPENSES, JSON.stringify(expenses));
        } else if (storedExpenses !== null) {
          // One-time migration from the old local list into Core. An explicit
          // [] is meaningful and must not trigger a resurrection from Core.
          if (!syncToCoreDatabase(expenses, budget, categories)) {
            throw new Error("Could not migrate saved records into Core Database.");
          }
          localStorage.setItem(initializedKey, "1");
          expenses = loadFromCoreIfEmpty(khataId) || [];
          localStorage.setItem(keys.EXPENSES, JSON.stringify(expenses));
        } else {
          // No old local list exists: adopt only records tagged as belonging
          // to this screen, then persist the initialized state (even if empty).
          expenses = coreRecords || [];
          localStorage.setItem(keys.EXPENSES, JSON.stringify(expenses));
          localStorage.setItem(initializedKey, "1");
        }
      }

      return { expenses, budget, categories };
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
      const keys = getStorageKeys();
      migrateLegacyStorage(keys);
      const previous = {
        expenses: localStorage.getItem(keys.EXPENSES),
        budget: localStorage.getItem(keys.BUDGET),
        categories: localStorage.getItem(keys.CATEGORIES)
      };
      try {
        localStorage.setItem(keys.EXPENSES, JSON.stringify(safeExpenses));
        localStorage.setItem(keys.BUDGET, String(safeBudget));
        localStorage.setItem(keys.CATEGORIES, JSON.stringify(safeCategories));
      } catch (writeError) {
        [keys.EXPENSES, keys.BUDGET, keys.CATEGORIES].forEach((key, index) => {
          const value = [previous.expenses, previous.budget, previous.categories][index];
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        });
        throw writeError;
      }
      const khataId = getActiveKhataId();
      if (khataId && window.AppRepositories && window.AppUtils) {
        if (!syncToCoreDatabase(safeExpenses, safeBudget, safeCategories)) {
          // Roll local values back: never report a successful save when Core,
          // the canonical transaction store, did not accept the change.
          [keys.EXPENSES, keys.BUDGET, keys.CATEGORIES].forEach((key, index) => {
            const value = [previous.expenses, previous.budget, previous.categories][index];
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
          });
          return false;
        }
        localStorage.setItem(getCoreInitializedKey(khataId), "1");
      } else {
        // Local-only fallback is used only when Core is genuinely unavailable.
        if (!syncToCoreDatabase(safeExpenses, safeBudget, safeCategories)) return false;
      }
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
      schemaVersion: 3,
      exportedAt: new Date().toISOString(),
      activeKhataId: getActiveKhataId(),
      budget: Number(budget) || 0,
      categories: normalizeCategories(categories),
      expenses: normalizeRecords(expenses),
      coreDatabase: (window.AppDatabase && typeof AppDatabase.exportData === "function")
        ? JSON.parse(AppDatabase.exportData()) : null
    };
    downloadBlob(JSON.stringify(payload, null, 2), "application/json", `khata-backup-${new Date().toISOString().slice(0, 10)}.json`);
  }

  function exportCSV(expenses) {
    const headers = ["Date", "Type", "Category", "Title", "Amount", "Note"];
    const escapeCell = (value) => {
      let text = String(value ?? "");
      // Spreadsheet formula injection: neutralize formula-leading content.
      if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const safeExpenses = normalizeRecords(expenses);
    const rows = safeExpenses.map((item) => [
      item.date, item.type, item.category, item.title, item.amount, item.note
    ].map(escapeCell).join(","));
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
          let coreDatabase = null;
          if (parsed.coreDatabase !== undefined && parsed.coreDatabase !== null) {
            const allowedTables = ["users", "khatas", "members", "transactions", "accounts", "categories", "budgets", "savingsGoals", "loans", "udhaarAccounts", "udhaarEntries"];
            if (!parsed.coreDatabase || !parsed.coreDatabase.tables ||
                allowedTables.some((name) => !Array.isArray(parsed.coreDatabase.tables[name]))) {
              throw new Error("The backup contains an invalid Core database.");
            }
            coreDatabase = parsed.coreDatabase;
          }
          resolve({
            expenses: validRecords,
            budget: safeBudget,
            categories: normalizeCategories(parsed.categories),
            coreDatabase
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
