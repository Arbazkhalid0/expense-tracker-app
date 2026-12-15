/* =========================================
   MY KHATA — CORE-ONLY EXPENSE STORAGE
   Core Database is the sole source of truth for transactions.
   Legacy localStorage expense keys are read once for migration only.
   ========================================= */

const AppStorage = (() => {
  "use strict";

  const LEGACY_KEYS = {
    EXPENSES: "ak_khata_expenses_en_v2",
    BUDGET: "ak_khata_budget_en_v2",
    CATEGORIES: "ak_khata_categories_en_v2"
  };
  const DEFAULT_CATEGORIES = ["Food", "Travel", "Bills", "Shopping", "Business", "Income", "Other"];

  function safeKhataToken(value) {
    return String(value || "default").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
  }
  function getKhataId() {
    if (!window.AppCoreReady || !window.AppKhataContext) return null;
    const ctx = AppKhataContext.getContext();
    return ctx && ctx.valid ? ctx.khataId : null;
  }
  function requireCore() {
    const khataId = getKhataId();
    if (!khataId || !window.AppRepositories || !window.AppModels || !window.AppUtils || !window.AppDatabase) {
      throw new Error("My Khata Core Database is not ready. Please reload and try again.");
    }
    return khataId;
  }
  function getLegacyMigrationKey(khataId) {
    return `mykhata_${safeKhataToken(khataId)}_legacy_settings_migrated_core_v1`;
  }
  function getInitializedKey(khataId) {
    return `mykhata_${safeKhataToken(khataId)}_core_expenses_initialized_v2`;
  }
  function normalizeCategories(value) {
    const source = Array.isArray(value) ? value : DEFAULT_CATEGORIES;
    const cleaned = source.filter(x => typeof x === "string").map(x => x.trim().slice(0, 40)).filter(Boolean);
    const result = [], seen = new Set();
    [...DEFAULT_CATEGORIES, ...cleaned].forEach(name => {
      const key = name.toLocaleLowerCase();
      if (!seen.has(key)) { seen.add(key); result.push(name); }
    });
    return result;
  }
  function isValidISODate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y,m,d] = value.split("-").map(Number);
    const dt = new Date(Date.UTC(y,m-1,d));
    return dt.getUTCFullYear()===y && dt.getUTCMonth()===m-1 && dt.getUTCDate()===d;
  }
  function normalizeRecords(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(item => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      const amount = Number(item.amount);
      return Number.isFinite(amount) && amount > 0 && amount <= 1e15 &&
        typeof item.title === "string" && item.title.trim() &&
        typeof item.category === "string" && item.category.trim() && isValidISODate(item.date);
    }).map(item => ({
      id: String(item.id || `${Date.now()}-${Math.random().toString(36).slice(2,8)}`),
      amount: Number(item.amount), title: item.title.trim().slice(0,120),
      category: item.category.trim().slice(0,40), date: item.date,
      note: typeof item.note === "string" ? item.note.slice(0,500) : "",
      type: item.type === "income" ? "income" : "expense"
    }));
  }
  function repository(khataId) { return AppRepositories.forKhata("transactions", khataId); }
  function withCoreRollback(work) {
    const snapshot = JSON.parse(AppDatabase.exportData());
    try {
      return work();
    } catch (error) {
      try { AppDatabase.importData(snapshot); }
      catch (restoreError) { console.error("Core rollback failed.", restoreError); }
      throw error;
    }
  }
  function isExpenseUiRecord(tx) {
    if (!tx || (tx.type !== "expense" && tx.type !== "income")) return false;
    const meta = tx.metadata || {};
    // IDs from the original Add Expense form use timestamp-random suffixes.
    const oldFormId = /^\d{13}-[a-z0-9]{4,8}$/i.test(String(tx.id || ""));
    const legacyUnlinkedRow = !meta.source && !meta.legacyId && !tx.accountId && !tx.categoryId;
    return meta.source === "legacy-expense-ui" || Boolean(meta.legacyId) || oldFormId || legacyUnlinkedRow;
  }
  function toUiRecord(tx) {
    const meta = tx.metadata || {};
    const amount = Number.isFinite(Number(tx.amountMinor))
      ? AppUtils.fromMinorUnits(Number(tx.amountMinor)) : Number(tx.amount || 0);
    return {
      id: String(meta.legacyId || tx.id), amount,
      title: tx.title || tx.description || "Record",
      category: meta.categoryName || (tx.type === "income" ? "Income" : "Other"),
      date: tx.date, note: tx.notes || tx.description || "",
      type: tx.type === "income" ? "income" : "expense"
    };
  }
  function getUiCoreRecords(khataId, repairMetadata = true) {
    const repo = repository(khataId);
    return repo.findAll().filter(isExpenseUiRecord).map(tx => {
      const meta = tx.metadata || {};
      if (repairMetadata && (meta.source !== "legacy-expense-ui" || !meta.legacyId)) {
        repo.update(tx.id, { metadata: Object.assign({}, meta, {
          source: "legacy-expense-ui", legacyId: String(tx.id),
          categoryName: meta.categoryName || (tx.type === "income" ? "Income" : "Other")
        }) });
      }
      return toUiRecord(tx);
    });
  }
  function syncToCoreDatabase(expenses, khataId) {
    const repo = repository(khataId);
    const existing = repo.findAll().filter(isExpenseUiRecord);
    const byLegacyId = new Map();
    existing.forEach(tx => {
      const id = String((tx.metadata && tx.metadata.legacyId) || tx.id);
      byLegacyId.set(id, tx);
    });
    const wanted = new Set();
    const user = AppKhataContext.getCurrentUser();

    // Upsert first. Do not delete anything until every requested record is safely stored.
    expenses.forEach(item => {
      const id = String(item.id);
      wanted.add(id);
      const previous = byLegacyId.get(id) || repo.findById(id);
      const metadata = { source: "legacy-expense-ui", legacyId: id, categoryName: item.category };
      if (previous) {
        if (!isExpenseUiRecord(previous) && !(previous.metadata && previous.metadata.legacyId === id)) {
          throw new Error("A Core transaction ID conflict was detected; no existing record was overwritten.");
        }
        const updated = repo.update(previous.id, {
          type: item.type, amountMinor: AppUtils.toMinorUnits(item.amount),
          currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR",
          date: item.date, title: item.title, description: item.note || "",
          notes: item.note || "", metadata
        });
        if (!updated) throw new Error("Could not update Core transaction " + id);
      } else {
        const tx = AppModels.createTransaction({
          khataId, createdBy: user ? user.id : null, type: item.type,
          amountMinor: AppUtils.toMinorUnits(item.amount),
          currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR",
          date: item.date, title: item.title, description: item.note || "",
          notes: item.note || "", metadata
        });
        tx.id = id;
        tx.metadata = metadata;
        const inserted = repo.insert(tx);
        if (!inserted) throw new Error("Could not insert Core transaction " + id);
      }
    });

    // Delete only records owned by this expense screen. Other Core modules remain untouched.
    existing.forEach(tx => {
      const id = String((tx.metadata && tx.metadata.legacyId) || tx.id);
      if (!wanted.has(id) && !repo.remove(tx.id)) throw new Error("Could not remove deleted Core transaction " + id);
    });

    if (window.AppState && typeof AppState.set === "function") {
      AppState.set("finance.transactions", repo.findAll());
    }
    return true;
  }
  function readLegacyRecords(khataId) {
    const token = safeKhataToken(khataId);
    const scopedKey = `mykhata_${token}_expenses_v3`;
    let raw = localStorage.getItem(scopedKey);
    if (raw === null) raw = localStorage.getItem(LEGACY_KEYS.EXPENSES);
    if (raw === null) return null;
    try { return normalizeRecords(JSON.parse(raw)); } catch (_) { return []; }
  }
  function loadCoreSettings(khataId) {
    const budgetRepo = AppRepositories.forKhata("budgets", khataId);
    const categoryRepo = AppRepositories.forKhata("categories", khataId);
    const budgetRecord = budgetRepo.findAll().find(x => x.metadata && x.metadata.source === "expense-screen-budget");
    const categoryRecords = categoryRepo.findAll().filter(x => x.metadata && x.metadata.source === "expense-screen-category" && x.isActive !== false);
    return {
      budget: budgetRecord ? AppUtils.fromMinorUnits(Number(budgetRecord.amountMinor || 0)) : null,
      categories: categoryRecords.length ? categoryRecords.map(x => x.name) : null
    };
  }
  function saveCoreSettings(khataId, budget, categories) {
    const context = AppKhataContext.getContext();
    const budgetRepo = AppRepositories.forKhata("budgets", khataId);
    const budgetId = `expense-screen-budget-${safeKhataToken(khataId)}`;
    const budgetData = {
      name: "Main Budget", amountMinor: AppUtils.toMinorUnits(budget), period: "monthly",
      startDate: AppUtils.getToday ? AppUtils.getToday() : new Date().toISOString().slice(0,10),
      endDate: null, isActive: true,
      metadata: { source: "expense-screen-budget" }
    };
    const oldBudget = budgetRepo.findById(budgetId);
    if (oldBudget) budgetRepo.update(budgetId, budgetData);
    else {
      const record = AppModels.createBudget({
        khataId, createdBy: context && context.user ? context.user.id : null,
        name: budgetData.name, amountMinor: budgetData.amountMinor,
        period: budgetData.period, startDate: budgetData.startDate, endDate: null
      });
      record.id = budgetId;
      record.metadata = budgetData.metadata;
      budgetRepo.insert(record);
    }

    const categoryRepo = AppRepositories.forKhata("categories", khataId);
    const existing = categoryRepo.findAll().filter(x => x.metadata && x.metadata.source === "expense-screen-category");
    const wanted = new Set();
    categories.forEach(name => {
      const categoryToken = encodeURIComponent(name.toLocaleLowerCase()).replace(/%/g, "_");
      const id = `expense-screen-category-${safeKhataToken(khataId)}-${categoryToken}`;
      wanted.add(id);
      const type = name.toLowerCase() === "income" ? "income" : "expense";
      const old = categoryRepo.findById(id);
      const changes = { name, type, isActive: true, metadata: { source: "expense-screen-category" } };
      if (old) categoryRepo.update(id, changes);
      else {
        const record = AppModels.createCategory({
          khataId, createdBy: context && context.user ? context.user.id : null,
          name, type
        });
        record.id = id;
        record.metadata = changes.metadata;
        categoryRepo.insert(record);
      }
    });
    existing.forEach(record => {
      if (!wanted.has(record.id) && record.isActive !== false) {
        categoryRepo.update(record.id, { isActive: false });
      }
    });
  }
  function readLegacySettings(khataId) {
    const token = safeKhataToken(khataId);
    const scopedBudget = `mykhata_${token}_budget_v3`;
    const scopedCategories = `mykhata_${token}_categories_v3`;
    let budget = Number(localStorage.getItem(scopedBudget) || localStorage.getItem(LEGACY_KEYS.BUDGET) || 0);
    if (!Number.isFinite(budget) || budget < 0) budget = 0;
    let categories = DEFAULT_CATEGORIES;
    try {
      const raw = localStorage.getItem(scopedCategories) || localStorage.getItem(LEGACY_KEYS.CATEGORIES);
      categories = normalizeCategories(raw ? JSON.parse(raw) : null);
    } catch (_) { categories = [...DEFAULT_CATEGORIES]; }
    return { budget, categories };
  }

  function loadData() {
    const khataId = requireCore();
    const initializedKey = getInitializedKey(khataId);
    let records = getUiCoreRecords(khataId, true);
    if (localStorage.getItem(initializedKey) !== "1") {
      const legacy = readLegacyRecords(khataId);
      if (legacy && legacy.length) {
        const merged = new Map(records.map(item => [String(item.id), item]));
        legacy.forEach(item => { if (!merged.has(String(item.id))) merged.set(String(item.id), item); });
        if (merged.size !== records.length) {
          withCoreRollback(() => syncToCoreDatabase([...merged.values()], khataId));
        }
        records = getUiCoreRecords(khataId, true);
      }
      localStorage.setItem(initializedKey, "1");
    }

    let settings = loadCoreSettings(khataId);
    if (localStorage.getItem(getLegacyMigrationKey(khataId)) !== "1") {
      const legacySettings = readLegacySettings(khataId);
      if (settings.budget === null) settings.budget = legacySettings.budget;
      if (settings.categories === null) settings.categories = legacySettings.categories;
      withCoreRollback(() => saveCoreSettings(khataId, settings.budget, normalizeCategories(settings.categories)));
      localStorage.setItem(getLegacyMigrationKey(khataId), "1");
      settings = loadCoreSettings(khataId);
    }
    return {
      expenses: normalizeRecords(records),
      budget: settings.budget === null ? 0 : settings.budget,
      categories: normalizeCategories(settings.categories)
    };
  }
  function saveData(expenses, budget, categories) {
    let khataId = null;
    try {
      khataId = requireCore();
      const safeExpenses = normalizeRecords(expenses);
      const safeBudget = Number(budget);
      const safeCategories = normalizeCategories(categories);
      if (!Number.isFinite(safeBudget) || safeBudget < 0) throw new Error("Invalid budget value.");
      withCoreRollback(() => {
        syncToCoreDatabase(safeExpenses, khataId);
        saveCoreSettings(khataId, safeBudget, safeCategories);
      });
      localStorage.setItem(getInitializedKey(khataId), "1");
      localStorage.setItem(getLegacyMigrationKey(khataId), "1");
      return true;
    } catch (error) {
      console.error("My Khata Core save failed; no success was reported.", error);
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
            const allowedTables = ["users", "khatas", "members", "transactions", "accounts", "categories", "budgets", "savingsGoals", "loans", "udhaarAccounts", "udhaarEntries", "activityLogs"];
            if (!parsed.coreDatabase || !parsed.coreDatabase.tables ||
                allowedTables.some((name) => name !== "activityLogs" && !Array.isArray(parsed.coreDatabase.tables[name])) ||
                (parsed.coreDatabase.tables.activityLogs !== undefined && !Array.isArray(parsed.coreDatabase.tables.activityLogs))) {
              throw new Error("The backup contains an invalid Core database.");
            }
            if (!Array.isArray(parsed.coreDatabase.tables.activityLogs)) parsed.coreDatabase.tables.activityLogs = [];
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
