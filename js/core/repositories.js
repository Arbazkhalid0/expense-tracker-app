/* =========================================
   MY KHATA — DATA REPOSITORIES
   ========================================= */

(function () {
  "use strict";

  const TABLES = {
    users: "users",
    khatas: "khatas",
    members: "members",
    transactions: "transactions",
    accounts: "accounts",
    categories: "categories",
    budgets: "budgets",
    savingsGoals: "savingsGoals",
    loans: "loans",
    udhaarAccounts: "udhaarAccounts",
    udhaarEntries: "udhaarEntries",
    activityLogs: "activityLogs"
  };

  function getTable(tableName) {
    if (!TABLES[tableName]) {
      throw new Error("Unknown repository.");
    }

    return TABLES[tableName];
  }

  function createRepository(tableName) {
    const table = getTable(tableName);

    function insert(record) {
      return AppDatabase.insert(table, record);
    }

    function findById(id) {
      return AppDatabase.getById(table, id);
    }

    function findAll(filters = {}) {
      return AppDatabase.getAll(table, filters);
    }

    function update(id, changes) {
      return AppDatabase.update(table, id, changes);
    }

    function remove(id) {
      return AppDatabase.remove(table, id);
    }

    function count(filters = {}) {
      return AppDatabase.count(table, filters);
    }

    return Object.freeze({
      insert,
      findById,
      findAll,
      update,
      remove,
      count
    });
  }

  const repositories = {};

  Object.keys(TABLES).forEach(function (name) {
    repositories[name] = createRepository(name);
  });

  // Get records belonging to one Khata only
  function forKhata(repositoryName, khataId) {
    if (!AppUtils.isNonEmptyString(khataId)) {
      throw new Error("Valid Khata ID is required.");
    }

    const repository = repositories[repositoryName];

    if (!repository) {
      throw new Error("Unknown repository.");
    }

    return Object.freeze({
      findAll: function (filters = {}) {
        return repository.findAll(
          Object.assign({}, filters, {
            khataId: khataId
          })
        );
      },

      findById: function (id) {
        const record = repository.findById(id);

        if (!record || record.khataId !== khataId) {
          return null;
        }

        return record;
      },

      insert: function (record) {
        if (
          record.khataId &&
          record.khataId !== khataId
        ) {
          throw new Error("Khata ID mismatch.");
        }

        return repository.insert(
          Object.assign({}, record, {
            khataId: khataId
          })
        );
      },

      update: function (id, changes) {
        const existing = repository.findById(id);

        if (
          !existing ||
          existing.khataId !== khataId
        ) {
          return null;
        }

        if (
          changes.khataId !== undefined &&
          changes.khataId !== khataId
        ) {
          throw new Error("Khata ID cannot be changed.");
        }

        return repository.update(
          id,
          Object.assign({}, changes, {
            khataId: khataId
          })
        );
      },

      remove: function (id) {
        const existing = repository.findById(id);

        if (
          !existing ||
          existing.khataId !== khataId
        ) {
          return false;
        }

        return repository.remove(id);
      },

      count: function (filters = {}) {
        return repository.count(
          Object.assign({}, filters, {
            khataId: khataId
          })
        );
      }
    });
  }

  window.AppRepositories = Object.freeze({
    users: repositories.users,
    khatas: repositories.khatas,
    members: repositories.members,
    transactions: repositories.transactions,
    accounts: repositories.accounts,
    categories: repositories.categories,
    budgets: repositories.budgets,
    savingsGoals: repositories.savingsGoals,
    loans: repositories.loans,
    udhaarAccounts: repositories.udhaarAccounts,
    udhaarEntries: repositories.udhaarEntries,
    activityLogs: repositories.activityLogs,
    forKhata: forKhata
  });

})();
