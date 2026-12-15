/* =========================================
   MY KHATA — LOCAL DATABASE ENGINE
   ========================================= */

(function () {
  "use strict";

  const DATABASE_KEY = "mykhata_database_v1";

  const TABLES = [
    "users",
    "khatas",
    "members",
    "transactions",
    "accounts",
    "categories",
    "budgets",
    "savingsGoals",
    "loans",
    "udhaarAccounts",
    "udhaarEntries",
    "activityLogs"
  ];

  let database = null;
  let initialized = false;

  function createEmptyDatabase() {
    const tables = {};

    TABLES.forEach(function (table) {
      tables[table] = [];
    });

    return {
      version: 2,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      tables: tables
    };
  }

  function validateDatabase(data) {
    if (
      !data ||
      typeof data !== "object" ||
      !data.tables ||
      typeof data.tables !== "object"
    ) {
      return false;
    }

    return TABLES.every(function (table) {
      // activityLogs was added in v2; older backups remain valid and are migrated on import.
      return table === "activityLogs"
        ? data.tables[table] === undefined || Array.isArray(data.tables[table])
        : Array.isArray(data.tables[table]);
    });
  }

  function persist() {
    if (!database) {
      throw new Error("Database is not initialized.");
    }

    database.updatedAt = new Date().toISOString();

    try {
      localStorage.setItem(
        DATABASE_KEY,
        JSON.stringify(database)
      );
    } catch (error) {
      throw new Error(
        "Unable to save database: " + error.message
      );
    }
  }

  function init() {
    if (initialized) {
      return true;
    }

    try {
      const savedData = localStorage.getItem(
        DATABASE_KEY
      );

      if (savedData) {
        const parsedData = JSON.parse(savedData);

        // Non-destructive schema migration: add the activity log table to older databases.
        if (parsedData && parsedData.tables && !Array.isArray(parsedData.tables.activityLogs)) {
          parsedData.tables.activityLogs = [];
          parsedData.version = Math.max(Number(parsedData.version) || 1, 2);
          localStorage.setItem(DATABASE_KEY, JSON.stringify(parsedData));
        }

        if (!validateDatabase(parsedData)) {
          throw new Error("Invalid database structure.");
        }

        database = parsedData;
      } else {
        database = createEmptyDatabase();
        persist();
      }

      initialized = true;

      return true;

    } catch (error) {
      console.error("Database initialization failed:", error);
      throw error;
    }
  }

  function ensureReady() {
    if (!initialized || !database) {
      throw new Error(
        "Initialize the database before using it."
      );
    }
  }

  function getTable(tableName) {
    ensureReady();

    if (!TABLES.includes(tableName)) {
      throw new Error("Unknown database table.");
    }

    return database.tables[tableName];
  }

  function insert(tableName, record) {
    const table = getTable(tableName);

    if (!AppUtils.isObject(record)) {
      throw new Error("Invalid record.");
    }

    if (!record.id) {
      throw new Error("Record ID is required.");
    }

    const duplicate = table.some(function (item) {
      return item.id === record.id;
    });

    if (duplicate) {
      throw new Error("Record already exists.");
    }

    const newRecord = AppUtils.clone(record);

    table.push(newRecord);

    try {
      persist();
    } catch (error) {
      table.pop();
      throw error;
    }

    return AppUtils.clone(newRecord);
  }

  function getById(tableName, id) {
    const table = getTable(tableName);

    const record = table.find(function (item) {
      return item.id === id;
    });

    return record
      ? AppUtils.clone(record)
      : null;
  }

  function getAll(tableName, filters = {}) {
    const table = getTable(tableName);

    return table.filter(function (record) {
      return Object.keys(filters).every(
        function (key) {
          return record[key] === filters[key];
        }
      );
    }).map(function (record) {
      return AppUtils.clone(record);
    });
  }

  function update(tableName, id, changes) {
    const table = getTable(tableName);

    const index = table.findIndex(function (item) {
      return item.id === id;
    });

    if (index === -1) {
      return null;
    }

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid update data.");
    }

    if (
      changes.id !== undefined &&
      changes.id !== id
    ) {
      throw new Error("Record ID cannot be changed.");
    }

    const previousRecord = table[index];

    const updatedRecord = Object.assign(
      {},
      previousRecord,
      AppUtils.clone(changes),
      {
        id: id,
        updatedAt: new Date().toISOString()
      }
    );

    table[index] = updatedRecord;

    try {
      persist();
    } catch (error) {
      table[index] = previousRecord;
      throw error;
    }

    return AppUtils.clone(updatedRecord);
  }

  function remove(tableName, id) {
    const table = getTable(tableName);

    const index = table.findIndex(function (item) {
      return item.id === id;
    });

    if (index === -1) {
      return false;
    }

    const removedRecord = table.splice(index, 1)[0];

    try {
      persist();
    } catch (error) {
      table.splice(index, 0, removedRecord);
      throw error;
    }

    return true;
  }

  function count(tableName, filters = {}) {
    return getAll(tableName, filters).length;
  }

  function exportData() {
    ensureReady();

    return JSON.stringify(
      AppUtils.clone(database),
      null,
      2
    );
  }

  function importData(data) {
    ensureReady();
    if (!validateDatabase(data)) {
      throw new Error("Backup database structure is invalid.");
    }
    const clean = createEmptyDatabase();
    TABLES.forEach(function (table) {
      const rows = Array.isArray(data.tables[table]) ? data.tables[table] : [];
      if (!Array.isArray(rows) || rows.some(function (row) {
        return !row || typeof row !== "object" || Array.isArray(row) ||
          typeof row.id !== "string" || !row.id.trim();
      })) {
        throw new Error("Backup contains invalid records in " + table + ".");
      }
      const ids = new Set();
      rows.forEach(function (row) {
        if (ids.has(row.id)) throw new Error("Backup contains duplicate IDs in " + table + ".");
        ids.add(row.id);
      });
      clean.tables[table] = AppUtils.clone(rows);
    });
    const previous = database;
    database = clean;
    try { persist(); } catch (error) { database = previous; throw error; }
    return true;
  }

  function getTableNames() {
    return TABLES.slice();
  }

  window.AppDatabase = Object.freeze({
    init,
    insert,
    getById,
    getAll,
    update,
    remove,
    count,
    exportData,
    importData,
    getTableNames
  });

})();
