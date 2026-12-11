/* Run with: node tests/regression.test.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function loadFinance() {
  const context = vm.createContext({ console, Date, Math, Number, String, Map, Set });
  vm.runInContext(fs.readFileSync(path.join(root, 'js/finance.js'), 'utf8'), context);
  return vm.runInContext('FinanceCore', context);
}

function loadStorage() {
  const data = new Map();
  let activeKhata = 'khata-a';
  const localStorage = {
    getItem: (key) => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key)
  };
  const context = vm.createContext({
    console, Date, Math, Number, String, Array, Set, Map, JSON, Promise,
    window: {}, localStorage
  });
  context.window = context;
  context.AppCoreReady = true;
  context.AppKhataContext = {
    getContext: () => ({ valid: true, khataId: activeKhata }),
    getCurrentUser: () => ({ id: 'test-user' })
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'js/storage.js'), 'utf8'), context);
  return {
    api: vm.runInContext('AppStorage', context),
    data,
    setKhata: (id) => { activeKhata = id; }
  };
}

const finance = loadFinance();
const totals = finance.categoryTotals([
  { type: 'expense', category: 'Food', amount: 25 },
  { type: 'expense', category: 'Bills', amount: 70 },
  { type: 'income', category: 'Income', amount: 100 }
]);
assert.deepEqual(JSON.parse(JSON.stringify(totals[0])), { category: 'Bills', amount: 70 });

const storage = loadStorage();
storage.data.set('ak_khata_expenses_en_v2', JSON.stringify([
  { id: 'old-1', amount: 10, title: 'Migrated', category: 'Food', date: '2026-01-01', type: 'expense' }
]));
const khataA = storage.api.loadData();
assert.equal(khataA.expenses.length, 1, 'legacy data should migrate into first active Khata');
storage.setKhata('khata-b');
const khataB = storage.api.loadData();
assert.equal(khataB.expenses.length, 0, 'new Khata must not inherit another Khata data');
assert.equal(storage.api.saveData([
  { id: 'b-1', amount: 12, title: 'Only B', category: 'Other', date: '2026-02-01', type: 'expense' }
], 100, ['Food', 'Other']), true);
storage.setKhata('khata-a');
assert.equal(storage.api.loadData().expenses[0].id, 'old-1', 'Khata A data must remain isolated');
console.log('Regression tests passed: category totals and Khata storage isolation.');
