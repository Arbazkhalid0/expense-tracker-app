/* =========================================
   MY KHATA — UDHAAR MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  const ACCOUNT_TYPES = [
    "shop",
    "hotel",
    "person",
    "other"
  ];

  const ENTRY_TYPES = [
    "purchase",
    "payment"
  ];

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getAccounts(khataId) {
    return AppRepositories.forKhata(
      "udhaarAccounts",
      khataId
    );
  }

  function getEntries(khataId) {
    return AppRepositories.forKhata(
      "udhaarEntries",
      khataId
    );
  }

  function validateAmount(amount) {
    const value = Number(amount);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(value))
    ) {
      throw new Error("Enter a valid amount.");
    }

    return AppUtils.toMinorUnits(value);
  }

  // Create a shop, hotel or other credit account
  function createAccount(data) {
    const context = getContext("canAddTransactions");

    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid Udhaar account.");
    }

    if (!AppUtils.isNonEmptyString(data.name)) {
      throw new Error("Shop or account name is required.");
    }

    const type = data.type || "shop";

    if (!ACCOUNT_TYPES.includes(type)) {
      throw new Error("Invalid Udhaar account type.");
    }

    // Opening balance can be zero or a positive amount
    const openingBalance = Number(
      data.openingBalance || 0
    );

    if (
      !Number.isFinite(openingBalance) ||
      openingBalance < 0 ||
      !Number.isSafeInteger(
        AppUtils.toMinorUnits(openingBalance)
      )
    ) {
      throw new Error("Invalid opening balance.");
    }

    const openingBalanceMinor =
      AppUtils.toMinorUnits(openingBalance);

    const account = AppModels.createUdhaarAccount({
      khataId: context.khataId,
      createdBy: context.user.id,
      name: data.name.trim(),
      type: type,
      phone: data.phone || "",
      address: data.address || "",
      openingBalanceMinor: openingBalanceMinor
    });

    const saved = getAccounts(
      context.khataId
    ).insert(account);

    AppEvents.emit("udhaar:account-created", {
      accountId: saved.id,
      khataId: context.khataId
    });

    return saved;
  }

  // List Udhaar accounts
  function getAccountsList(includeInactive) {
    const context = AppKhataContext.requireContext();

    let accounts = getAccounts(
      context.khataId
    ).findAll();

    if (includeInactive !== true) {
      accounts = accounts.filter(function (account) {
        return account.isActive === true;
      });
    }

    return accounts;
  }

  // Find one account
  function getAccount(accountId) {
    const context = AppKhataContext.requireContext();

    return getAccounts(
      context.khataId
    ).findById(accountId);
  }

  // Add a purchase or payment entry
  function addEntry(data) {
    const context = getContext("canAddTransactions");

    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid Udhaar entry.");
    }

    if (!ENTRY_TYPES.includes(data.type)) {
      throw new Error("Invalid Udhaar entry type.");
    }

    const account = getAccounts(
      context.khataId
    ).findById(data.udhaarAccountId);

    if (!account || !account.isActive) {
      throw new Error("Active Udhaar account not found.");
    }

    const amountMinor = validateAmount(data.amount);

    const date = data.date || AppUtils.getToday();

    if (!AppUtils.isValidDate(date)) {
      throw new Error("Invalid entry date.");
    }

    if (
      data.type === "purchase" &&
      !AppUtils.isNonEmptyString(data.title)
    ) {
      throw new Error("Purchase details are required.");
    }

    if (data.type === "payment") {
      const currentBalance = getBalance(
        account.id
      ).remainingMinor;

      if (amountMinor > currentBalance) {
        throw new Error("Payment exceeds outstanding Udhaar.");
      }
    }

    const entry = AppModels.createUdhaarEntry({
      khataId: context.khataId,
      createdBy: context.user.id,
      udhaarAccountId: account.id,
      type: data.type,
      amountMinor: amountMinor,
      date: date,
      title: data.title || (
        data.type === "payment" ? "Payment" : ""
      ),
      description: data.description || "",
      paymentAccountId: data.paymentAccountId || null
    });

    const saved = getEntries(
      context.khataId
    ).insert(entry);

    AppEvents.emit("udhaar:entry-created", {
      entryId: saved.id,
      accountId: account.id,
      type: saved.type,
      khataId: context.khataId
    });

    return saved;
  }

  // Calculate outstanding balance
  function getBalance(accountId) {
    const context = AppKhataContext.requireContext();

    const account = getAccounts(
      context.khataId
    ).findById(accountId);

    if (!account) {
      throw new Error("Udhaar account not found.");
    }

    const entries = getEntries(
      context.khataId
    ).findAll({
      udhaarAccountId: accountId
    });

    let purchasesMinor = 0;
    let paymentsMinor = 0;

    entries.forEach(function (entry) {
      if (entry.type === "purchase") {
        purchasesMinor += entry.amountMinor;
      }

      if (entry.type === "payment") {
        paymentsMinor += entry.amountMinor;
      }
    });

    const remainingMinor =
      account.openingBalanceMinor +
      purchasesMinor -
      paymentsMinor;

    return {
      accountId: accountId,
      openingBalanceMinor: account.openingBalanceMinor,
      purchasesMinor: purchasesMinor,
      paymentsMinor: paymentsMinor,
      remainingMinor: remainingMinor
    };
  }

  // Get complete account history
  function getHistory(accountId, filters) {
    const context = AppKhataContext.requireContext();

    const account = getAccounts(
      context.khataId
    ).findById(accountId);

    if (!account) {
      throw new Error("Udhaar account not found.");
    }

    filters = filters || {};

    let entries = getEntries(
      context.khataId
    ).findAll({
      udhaarAccountId: accountId
    });

    if (filters.type) {
      entries = entries.filter(function (entry) {
        return entry.type === filters.type;
      });
    }

    if (filters.from) {
      if (!AppUtils.isValidDate(filters.from)) {
        throw new Error("Invalid start date.");
      }

      entries = entries.filter(function (entry) {
        return entry.date >= filters.from;
      });
    }

    if (filters.to) {
      if (!AppUtils.isValidDate(filters.to)) {
        throw new Error("Invalid end date.");
      }

      entries = entries.filter(function (entry) {
        return entry.date <= filters.to;
      });
    }

    return entries.sort(function (a, b) {
      return b.date.localeCompare(a.date);
    });
  }

  // Calculate all Udhaar balances
  function getSummary() {
    const accounts = getAccountsList();
    let totalRemainingMinor = 0;

    const details = accounts.map(function (account) {
      const balance = getBalance(account.id);

      totalRemainingMinor += balance.remainingMinor;

      return {
        account: account,
        balance: balance
      };
    });

    return {
      totalRemainingMinor: totalRemainingMinor,
      accountCount: accounts.length,
      accounts: details
    };
  }

  // Update account details
  function updateAccount(accountId, changes) {
    const context = getContext("canManageSettings");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid account update.");
    }

    const repository = getAccounts(context.khataId);
    const account = repository.findById(accountId);

    if (!account) {
      throw new Error("Udhaar account not found.");
    }

    const safeChanges = {};

    if (changes.name !== undefined) {
      if (!AppUtils.isNonEmptyString(changes.name)) {
        throw new Error("Account name is required.");
      }

      safeChanges.name = changes.name.trim();
    }

    ["phone", "address"].forEach(function (field) {
      if (changes[field] !== undefined) {
        safeChanges[field] = String(changes[field]);
      }
    });

    if (changes.type !== undefined) {
      if (!ACCOUNT_TYPES.includes(changes.type)) {
        throw new Error("Invalid account type.");
      }

      safeChanges.type = changes.type;
    }

    const updated = repository.update(
      accountId,
      safeChanges
    );

    AppEvents.emit("udhaar:account-updated", {
      accountId: accountId,
      khataId: context.khataId
    });

    return updated;
  }

  // Archive account without deleting history
  function archiveAccount(accountId) {
    const context = getContext("canManageSettings");

    const repository = getAccounts(context.khataId);
    const account = repository.findById(accountId);

    if (!account) {
      throw new Error("Udhaar account not found.");
    }

    const balance = getBalance(accountId);

    if (balance.remainingMinor > 0) {
      throw new Error(
        "Settle the outstanding balance before archiving."
      );
    }

    const updated = repository.update(accountId, {
      isActive: false,
      archivedAt: new Date().toISOString()
    });

    AppEvents.emit("udhaar:account-archived", {
      accountId: accountId,
      khataId: context.khataId
    });

    return updated;
  }

  window.AppUdhaarService = Object.freeze({
    createAccount,
    getAccountsList,
    getAccount,
    addEntry,
    getBalance,
    getHistory,
    getSummary,
    updateAccount,
    archiveAccount
  });

})();
