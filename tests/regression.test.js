/* Run with: node tests/regression.test.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function createCoreHarness(shared) {
  const localStorage = {
    getItem: key => shared.local.has(key) ? shared.local.get(key) : null,
    setItem: (key, value) => shared.local.set(key, String(value)),
    removeItem: key => shared.local.delete(key)
  };
  const AppUtils = {
    toMinorUnits: amount => Math.round(Number(amount) * 100),
    fromMinorUnits: amount => Number(amount) / 100,
    isObject: value => value !== null && typeof value === 'object' && !Array.isArray(value),
    clone: value => JSON.parse(JSON.stringify(value)),
    getToday: () => '2026-12-13'
  };
  const AppModels = {
    createBudget: data => ({ id: `budget-${Math.random()}`, khataId: data.khataId, createdBy: data.createdBy, name: data.name, amountMinor: data.amountMinor, period: data.period, startDate: data.startDate, endDate: data.endDate, isActive: true }),
    createCategory: data => ({ id: `category-${Math.random()}`, khataId: data.khataId, createdBy: data.createdBy, name: data.name, type: data.type, isActive: true }),
    createTransaction: data => ({
      id: `core-${Math.random()}`, khataId: data.khataId, createdBy: data.createdBy,
      type: data.type, amountMinor: data.amountMinor, currency: data.currency,
      date: data.date, title: data.title, description: data.description,
      notes: data.notes, metadata: data.metadata || {}
    })
  };
  const AppDatabase = {
    exportData: () => JSON.stringify({ tables: Object.fromEntries(Object.entries(shared.tables).map(([name, map]) => [name, [...map.values()]])) }),
    importData: data => {
      Object.entries(data.tables).forEach(([name, rows]) => {
        const map = shared.tables[name];
        if (!map) return;
        map.clear(); rows.forEach(row => map.set(row.id, structuredClone(row)));
      });
      return true;
    }
  };
  const AppRepositories = {
    forKhata: (table, khataId) => {
      const tableMap = shared.tables[table];
      return {
        findAll: () => [...tableMap.values()].filter(x => x.khataId === khataId).map(x => structuredClone(x)),
        findById: id => {
          const row = tableMap.get(id);
          return row && row.khataId === khataId ? structuredClone(row) : null;
        },
        insert: row => {
          if (tableMap.has(row.id)) throw new Error('duplicate id');
          tableMap.set(row.id, structuredClone({ ...row, khataId }));
          return structuredClone(row);
        },
        update: (id, changes) => {
          const row = tableMap.get(id);
          if (!row || row.khataId !== khataId) return null;
          const next = { ...row, ...structuredClone(changes), id, khataId };
          tableMap.set(id, next);
          return structuredClone(next);
        },
        remove: id => {
          const row = tableMap.get(id);
          if (!row || row.khataId !== khataId) return false;
          return tableMap.delete(id);
        }
      };
    }
  };
  const context = vm.createContext({
    console, Date, Math, Number, String, Array, Set, Map, JSON, Object, RegExp,
    localStorage, AppUtils, AppModels, AppRepositories,
    AppConfig: { DEFAULT_CURRENCY: 'PKR' },
    AppKhataContext: { getContext: () => ({ valid: true, khataId: 'khata-a' }), getCurrentUser: () => ({ id: 'user-a' }) },
    AppDatabase, AppCoreReady: true,
    AppState: { set() {} }
  });
  context.window = context;
  vm.runInContext(fs.readFileSync(path.join(root, 'js/storage.js'), 'utf8'), context);
  return { api: vm.runInContext('AppStorage', context), context, localStorage };
}

// Core-only save -> refresh -> delete -> refresh must retain the intended state.
const shared = { local: new Map(), transactions: new Map(), tables: null };
shared.tables = { transactions: shared.transactions, budgets: new Map(), categories: new Map() };
let app = createCoreHarness(shared);
assert.equal(app.api.loadData().expenses.length, 0);
const record = { id: '1790000000000-ab12', amount: 125.5, title: 'Test expense', category: 'Food', date: '2026-12-13', note: 'saved in core', type: 'expense' };
assert.equal(app.api.saveData([record], 5000, ['Food']), true);
assert.equal(shared.transactions.get(record.id).metadata.source, 'legacy-expense-ui');
app = createCoreHarness(shared); // simulate a full page reload; same persisted DB and browser storage
assert.equal(app.api.loadData().expenses.length, 1, 'saved transaction must survive refresh');
const refreshed = app.api.loadData();
assert.equal(refreshed.expenses[0].title, 'Test expense');
assert.equal(refreshed.budget, 5000, 'budget settings must survive refresh in Core');
assert.ok(refreshed.categories.includes('Food'), 'category settings must survive refresh in Core');
assert.equal(app.api.saveData([], 5000, ['Food']), true);
app = createCoreHarness(shared);
assert.equal(app.api.loadData().expenses.length, 0, 'deleted transaction must stay deleted after refresh');
assert.equal(shared.transactions.has(record.id), false);

// Transactions belonging to other Core features must never be imported or removed.
shared.transactions.set('transfer-1', { id: 'transfer-1', khataId: 'khata-a', type: 'transfer', amountMinor: 1000, title: 'Transfer', date: '2026-12-13', metadata: { source: 'transfer' } });
app = createCoreHarness(shared);
assert.equal(app.api.saveData([], 0, []), true);
assert.equal(shared.transactions.has('transfer-1'), true, 'other Core feature records must remain untouched');

// Repair rows created by the previous model bug (form ID but empty metadata).
const orphan = { id: '1790000000001-cd34', khataId: 'khata-a', type: 'income', amountMinor: 30000, currency: 'PKR', date: '2026-12-12', title: 'Old saved income', description: '', notes: '', metadata: {} };
shared.transactions.set(orphan.id, orphan);
app = createCoreHarness(shared);
const repaired = app.api.loadData().expenses;
assert.equal(repaired.length, 1);
assert.equal(repaired[0].title, 'Old saved income');
assert.equal(shared.transactions.get(orphan.id).metadata.source, 'legacy-expense-ui');

// Legacy browser data is imported once into Core, then Core owns the record.
const legacyShared = { local: new Map([['ak_khata_expenses_en_v2', JSON.stringify([{ id: 'old-1', amount: 10, title: 'Migrated', category: 'Food', date: '2026-01-01', type: 'expense' }])]]), transactions: new Map(), tables: null };
legacyShared.tables = { transactions: legacyShared.transactions, budgets: new Map(), categories: new Map() };
app = createCoreHarness(legacyShared);
assert.equal(app.api.loadData().expenses[0].id, 'old-1');
assert.equal(legacyShared.transactions.get('old-1').metadata.source, 'legacy-expense-ui');
console.log('Regression tests passed: Core save/refresh, delete/refresh, Core budget/category persistence, orphan recovery, legacy migration, and isolation of other Core modules.');
