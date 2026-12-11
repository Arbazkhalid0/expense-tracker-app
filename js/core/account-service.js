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
      "description"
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

  // Calculate the real cash balance from all ledger movements.
  // Loan and Udhaar movements are deliberately not income/expense.
  function getBalance(accountId) {
    const context = AppKhataContext.requireContext();
    const account = getRepository(context.khataId).findById(accountId);

    if (!account) {
      throw new Error("Account not found.");
    }

    let balance = Number(account.openingBalanceMinor || 0);

    const transactions = AppRepositories.forKhata(
      "transactions",
      context.khataId
    ).findAll({ accountId: accountId });

    transactions.forEach(function (transaction) {
      const amount = Number(transaction.amountMinor || 0);
      const metadata = transaction.metadata || {};

      if (!Number.isSafeInteger(amount) || amount < 0) {
        throw new Error("Invalid transaction amount in account ledger.");
      }

      // New ledger records use one explicit cash-flow direction.
      if (metadata.accountEffect === "in") {
        balance += amount;
        return;
      }

      if (metadata.accountEffect === "out") {
        balance -= amount;
        return;
      }

      if (metadata.accountEffect === "none") {
        return;
      }

      // Backward compatibility for records created before accountEffect.
      if (transaction.type === "income") {
        balance += amount;
      } else if (transaction.type === "expense") {
        balance -= amount;
      } else if (transaction.type === "transfer") {
        if (metadata.direction === "outgoing") {
          balance -= amount;
        } else if (metadata.direction === "incoming") {
          balance += amount;
        }
      } else if (transaction.type === "loan") {
        if (metadata.movement === "borrowed") {
          balance += amount;
        } else if (metadata.movement === "lent") {
          balance -= amount;
        }
      } else if (transaction.type === "repayment") {
        if (
          metadata.movement === "borrowed-repayment" ||
          metadata.movement === "udhaar-payment"
        ) {
          balance -= amount;
        } else if (metadata.movement === "lent-repayment") {
          balance += amount;
        }
      }
    });

    if (!Number.isSafeInteger(balance)) {
      throw new Error("Account balance exceeds the supported amount.");
    }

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

    const balance = getBalance(accountId);
    if (balance.balanceMinor !== 0) {
      throw new Error(
        "Move the remaining balance to another account before archiving this account."
      );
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
