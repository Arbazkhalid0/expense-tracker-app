/* =========================================
   MY KHATA — ACCOUNT MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getRepository(khataId) {
    return AppRepositories.forKhata(
      "accounts",
      khataId
    );
  }

  const ACCOUNT_TYPES = [
    "cash",
    "bank",
    "easypaisa",
    "jazzcash",
    "wallet",
    "other"
  ];

  function validateAccountData(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid account information.");
    }

    if (!AppUtils.isNonEmptyString(data.name)) {
      throw new Error("Account name is required.");
    }

    if (!ACCOUNT_TYPES.includes(data.type)) {
      throw new Error("Invalid account type.");
    }

    const balance = Number(
      data.openingBalance || 0
    );

    if (
      !Number.isFinite(balance) ||
      !Number.isSafeInteger(
        AppUtils.toMinorUnits(balance)
      ) ||
      balance < 0
    ) {
      throw new Error("Invalid opening balance.");
    }

    return true;
  }

  // Create a new account
  function create(data) {
    const context = getContext("canAddTransactions");

    validateAccountData(data);

    const account = AppModels.createAccount({
      khataId: context.khataId,
      createdBy: context.user.id,
      name: data.name.trim(),
      type: data.type,
      currency: data.currency || AppConfig.DEFAULT_CURRENCY,
      openingBalanceMinor: AppUtils.toMinorUnits(
        data.openingBalance || 0
      ),
      description: data.description || ""
    });

    const saved = getRepository(
      context.khataId
    ).insert(account);

    AppEvents.emit("account:created", {
      accountId: saved.id,
      khataId: context.khataId
    });

    return saved;
  }

  // Get all accounts of the active Khata
  function getAll(includeInactive) {
    const context = AppKhataContext.requireContext();

    const accounts = getRepository(
      context.khataId
    ).findAll();

    if (includeInactive === true) {
      return accounts;
    }

    return accounts.filter(function (account) {
      return account.isActive === true;
    });
  }

  // Find one account
  function getById(accountId) {
    const context = AppKhataContext.requireContext();

    return getRepository(
      context.khataId
    ).findById(accountId);
  }

  // Rename or update account details
  function update(accountId, changes) {
    const context = getContext("canManageSettings");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid update information.");
    }

    const repository = getRepository(
      context.khataId
    );

    const existing = repository.findById(accountId);

    if (!existing) {
      throw new Error("Account not found.");
    }

    const allowedFields = [
      "name",
      "description",
      "isActive"
    ];

    const safeChanges = {};

    allowedFields.forEach(function (field) {
      if (changes[field] !== undefined) {
        safeChanges[field] = changes[field];
      }
    });

    if (
      safeChanges.name !== undefined &&
      !AppUtils.isNonEmptyString(safeChanges.name)
    ) {
      throw new Error("Account name cannot be empty.");
    }

    if (
      safeChanges.isActive !== undefined &&
      typeof safeChanges.isActive !== "boolean"
    ) {
      throw new Error("Invalid account status.");
    }

    const updated = repository.update(
      accountId,
      safeChanges
    );

    AppEvents.emit("account:updated", {
      accountId: accountId,
      khataId: context.khataId
    });

    return updated;
  }

  // Calculate account balance from its opening balance
  // and recorded income and expense transactions
  function getBalance(accountId) {
    function getBalance(accountId) {
  const context = AppKhataContext.requireContext();

  const account = getRepository(
    context.khataId
  ).findById(accountId);

  if (!account) {
    throw new Error("Account not found.");
  }

  let balance = account.openingBalanceMinor || 0;

  const transactions = AppRepositories.forKhata(
    "transactions",
    context.khataId
  ).findAll({
    accountId: accountId
  });

  transactions.forEach(function (transaction) {

    if (transaction.type === "income") {
      balance += transaction.amountMinor;
    }

    else if (transaction.type === "expense") {
      balance -= transaction.amountMinor;
    }

    else if (transaction.type === "transfer") {

      if (
        transaction.metadata &&
        transaction.metadata.direction === "outgoing"
      ) {
        balance -= transaction.amountMinor;
      }

      else if (
        transaction.metadata &&
        transaction.metadata.direction === "incoming"
      ) {
        balance += transaction.amountMinor;
      }

    }

  });

  return {
    accountId: accountId,
    balanceMinor: balance,
    currency: account.currency
  };
}

  // Get balances of all active accounts
  function getAllBalances() {
    return getAll().map(function (account) {
      return {
        account: account,
        balance: getBalance(account.id)
      };
    });
  }

  // Archive an account instead of deleting its history
  function archive(accountId) {
    const context = getContext("canManageSettings");

    const repository = getRepository(
      context.khataId
    );

    const account = repository.findById(accountId);

    if (!account) {
      throw new Error("Account not found.");
    }

    const updated = repository.update(
      accountId,
      {
        isActive: false,
        archivedAt: new Date().toISOString()
      }
    );

    AppEvents.emit("account:archived", {
      accountId: accountId,
      khataId: context.khataId
    });

    return updated;
  }

  window.AppAccountService = Object.freeze({
    create,
    getAll,
    getById,
    update,
    getBalance,
    getAllBalances,
    archive
  });

})();
