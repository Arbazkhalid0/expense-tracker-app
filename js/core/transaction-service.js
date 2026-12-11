/* =========================================
   MY KHATA — TRANSACTION SERVICE
   ========================================= */

(function () {
  "use strict";

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function validateTransactionData(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid transaction data.");
    }

    if (!["income", "expense"].includes(data.type)) {
      throw new Error("Transaction must be income or expense.");
    }

    const amount = Number(data.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Enter a valid amount.");
    }

    if (!AppUtils.isNonEmptyString(data.accountId)) {
      throw new Error("Select a payment account.");
    }

    if (!AppUtils.isValidDate(data.date || AppUtils.getToday())) {
      throw new Error("Invalid transaction date.");
    }

    return true;
  }

  function add(data) {
    const context = getContext("canAddTransactions");

    validateTransactionData(data);

    const accountRepository = AppRepositories.forKhata(
      "accounts",
      context.khataId
    );

    const account = accountRepository.findById(
      data.accountId
    );

    if (!account || !account.isActive) {
      throw new Error("Selected account is unavailable.");
    }

    const amountMinor = AppUtils.toMinorUnits(data.amount);

    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      throw new Error("Invalid transaction amount.");
    }

    const transaction = AppModels.createTransaction({
      khataId: context.khataId,
      createdBy: context.user.id,
      type: data.type,
      amountMinor: amountMinor,
      currency: account.currency,
      categoryId: data.categoryId || null,
      accountId: data.accountId,
      date: data.date || AppUtils.getToday(),
      title: data.title || "",
      description: data.description || "",
      notes: data.notes || ""
    });

    const validation = AppValidator.validateTransaction({
      id: transaction.id,
      khataId: transaction.khataId,
      createdBy: transaction.createdBy,
      type: transaction.type,
      amount: AppUtils.fromMinorUnits(transaction.amountMinor),
      date: transaction.date
    });

    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }

    const repository = AppRepositories.forKhata(
      "transactions",
      context.khataId
    );

    const saved = repository.insert(transaction);

    AppEvents.emit("transaction:created", {
      transactionId: saved.id,
      khataId: context.khataId,
      type: saved.type
    });

    return saved;
  }

  function getAll(filters) {
    const context = AppKhataContext.requireContext();

    const repository = AppRepositories.forKhata(
      "transactions",
      context.khataId
    );

    return repository.findAll(filters || {});
  }

  function getById(transactionId) {
    const context = AppKhataContext.requireContext();

    const repository = AppRepositories.forKhata(
      "transactions",
      context.khataId
    );

    return repository.findById(transactionId);
  }

  function update(transactionId, changes) {
    const context = getContext("canEditTransactions");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid update data.");
    }

    const repository = AppRepositories.forKhata(
      "transactions",
      context.khataId
    );

    const existing = repository.findById(transactionId);

    if (!existing) {
      throw new Error("Transaction not found.");
    }

    const allowedFields = [
      "categoryId",
      "accountId",
      "date",
      "title",
      "description",
      "notes"
    ];

    if (changes.amount !== undefined) {
      const amount = Number(changes.amount);

      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Invalid transaction amount.");
      }

      changes.amountMinor = AppUtils.toMinorUnits(amount);
    }

    const safeChanges = {};

    allowedFields.forEach(function (field) {
      if (changes[field] !== undefined) {
        safeChanges[field] = changes[field];
      }
    });

    if (changes.amountMinor !== undefined) {
      safeChanges.amountMinor = changes.amountMinor;
    }

    if (safeChanges.date !== undefined &&
        !AppUtils.isValidDate(safeChanges.date)) {
      throw new Error("Invalid transaction date.");
    }

    if (safeChanges.accountId !== undefined) {
      const account = AppRepositories.forKhata(
        "accounts",
        context.khataId
      ).findById(safeChanges.accountId);

      if (!account || !account.isActive) {
        throw new Error("Selected account is unavailable.");
      }
    }

    const updated = repository.update(
      transactionId,
      safeChanges
    );

    AppEvents.emit("transaction:updated", {
      transactionId: transactionId,
      khataId: context.khataId
    });

    return updated;
  }

  function remove(transactionId) {
    const context = getContext("canDeleteTransactions");

    const repository = AppRepositories.forKhata(
      "transactions",
      context.khataId
    );

    const existing = repository.findById(transactionId);

    if (!existing) {
      throw new Error("Transaction not found.");
    }

    const deleted = repository.remove(transactionId);

    if (deleted) {
      AppEvents.emit("transaction:deleted", {
        transactionId: transactionId,
        khataId: context.khataId
      });
    }

    return deleted;
  }

  function getSummary() {
    const transactions = getAll();

    let incomeMinor = 0;
    let expenseMinor = 0;

    transactions.forEach(function (transaction) {
      if (transaction.type === "income") {
        incomeMinor += transaction.amountMinor;
      }

      if (transaction.type === "expense") {
        expenseMinor += transaction.amountMinor;
      }
    });

    return {
      incomeMinor: incomeMinor,
      expenseMinor: expenseMinor,
      balanceChangeMinor: incomeMinor - expenseMinor,
      currency: transactions[0]
        ? transactions[0].currency
        : AppConfig.DEFAULT_CURRENCY
    };
  }

  window.AppTransactionService = Object.freeze({
    add,
    getAll,
    getById,
    update,
    remove,
    getSummary
  });

})();
