/* =========================================
   MY KHATA — SAVINGS GOALS SERVICE
   ========================================= */

(function () {
  "use strict";

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getRepository(khataId) {
    return AppRepositories.forKhata(
      "savingsGoals",
      khataId
    );
  }

  function getTransactionRepository(khataId) {
    return AppRepositories.forKhata("transactions", khataId);
  }

  function getMovementAccount(khataId, accountId) {
    if (!AppUtils.isNonEmptyString(accountId)) {
      throw new Error("Select the cash or bank account for this savings movement.");
    }

    const account = AppRepositories.forKhata(
      "accounts",
      khataId
    ).findById(accountId);

    if (!account || account.isActive !== true) {
      throw new Error("Selected account is unavailable.");
    }

    return account;
  }

  function createSavingsLedger(context, goal, account, amountMinor, movement, details) {
    const date = details.date || AppUtils.getToday();

    if (!AppUtils.isValidDate(date)) {
      throw new Error("Invalid savings movement date.");
    }

    const transaction = AppModels.createTransaction({
      khataId: context.khataId,
      createdBy: context.user.id,
      type: "repayment",
      amountMinor: amountMinor,
      currency: account.currency,
      accountId: account.id,
      date: date,
      title: movement === "deposit" ? "Savings Deposit" : "Savings Withdrawal",
      description: details.note || goal.name,
      relatedRecordId: goal.id
    });

    transaction.metadata = {
      source: "savings",
      movement: movement,
      goalId: goal.id,
      accountEffect: movement === "deposit" ? "out" : "in"
    };

    return getTransactionRepository(context.khataId).insert(transaction);
  }

  function validateGoal(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid savings goal.");
    }

    if (!AppUtils.isNonEmptyString(data.name)) {
      throw new Error("Goal name is required.");
    }

    const amount = Number(data.targetAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(amount))
    ) {
      throw new Error("Enter a valid target amount.");
    }

    if (
      data.targetDate &&
      !AppUtils.isValidDate(data.targetDate)
    ) {
      throw new Error("Invalid target date.");
    }

    return true;
  }

  function create(data) {
    const context = getContext("canManageSettings");

    validateGoal(data);

    const goal = AppModels.createSavingsGoal({
      khataId: context.khataId,
      createdBy: context.user.id,
      name: data.name.trim(),
      targetAmountMinor: AppUtils.toMinorUnits(
        data.targetAmount
      ),
      targetDate: data.targetDate || null,
      description: data.description || ""
    });

    const saved = getRepository(
      context.khataId
    ).insert(goal);

    AppEvents.emit("savings:goal-created", {
      goalId: saved.id,
      khataId: context.khataId
    });

    return saved;
  }

  function getAll(includeInactive) {
    const context = AppKhataContext.requireContext();

    let goals = getRepository(
      context.khataId
    ).findAll();

    if (includeInactive !== true) {
      goals = goals.filter(function (goal) {
        return goal.status === "active";
      });
    }

    return goals;
  }

  function getById(goalId) {
    const context = AppKhataContext.requireContext();

    return getRepository(
      context.khataId
    ).findById(goalId);
  }

  function getProgress(goalId) {
    const goal = getById(goalId);

    if (!goal) {
      throw new Error("Savings goal not found.");
    }

    const remainingMinor = Math.max(
      0,
      goal.targetAmountMinor - goal.savedAmountMinor
    );

    const percentage = goal.targetAmountMinor > 0
      ? Math.min(
          100,
          Math.round(
            goal.savedAmountMinor /
            goal.targetAmountMinor * 100
          )
        )
      : 0;

    return {
      goalId: goal.id,
      targetMinor: goal.targetAmountMinor,
      savedMinor: goal.savedAmountMinor,
      remainingMinor: remainingMinor,
      percentage: percentage,
      completed: goal.savedAmountMinor >= goal.targetAmountMinor
    };
  }

  function addMoney(goalId, amount, details) {
    const context = getContext("canAddTransactions");
    const value = Number(amount);
    const amountMinor = AppUtils.toMinorUnits(value);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      !Number.isSafeInteger(amountMinor) ||
      amountMinor > AppConfig.TRANSACTION.MAX_AMOUNT * 100
    ) {
      throw new Error("Enter a valid savings amount.");
    }

    details = details || {};
    const account = getMovementAccount(context.khataId, details.accountId);
    const accountBalance = AppAccountService.getBalance(account.id);

    if (accountBalance.balanceMinor < amountMinor) {
      throw new Error("Insufficient balance in the selected account.");
    }

    const repository = getRepository(context.khataId);
    const goal = repository.findById(goalId);

    if (!goal || goal.status !== "active") {
      throw new Error("Active savings goal not found.");
    }

    if (goal.currency && goal.currency !== account.currency) {
      throw new Error("Savings account currency does not match the goal currency.");
    }

    const newSavedAmount = goal.savedAmountMinor + amountMinor;

    if (!Number.isSafeInteger(newSavedAmount)) {
      throw new Error("Savings amount exceeds the allowed limit.");
    }

    let ledgerEntry = null;
    try {
      ledgerEntry = createSavingsLedger(
        context, goal, account, amountMinor, "deposit", details
      );

      const updated = repository.update(goalId, {
        savedAmountMinor: newSavedAmount,
        currency: account.currency,
        status: newSavedAmount >= goal.targetAmountMinor
          ? "completed"
          : "active"
      });

      if (!updated) {
        throw new Error("Unable to update savings goal.");
      }

      AppEvents.emit("savings:money-added", {
        goalId: goalId,
        amountMinor: amountMinor,
        khataId: context.khataId
      });

      if (updated.status === "completed") {
        AppEvents.emit("savings:goal-completed", {
          goalId: goalId,
          khataId: context.khataId
        });
      }

      return updated;
    } catch (error) {
      if (ledgerEntry) {
        getTransactionRepository(context.khataId).remove(ledgerEntry.id);
      }
      throw error;
    }
  }

  function withdrawMoney(goalId, amount, details) {
    const context = getContext("canAddTransactions");
    const value = Number(amount);
    const amountMinor = AppUtils.toMinorUnits(value);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      !Number.isSafeInteger(amountMinor) ||
      amountMinor > AppConfig.TRANSACTION.MAX_AMOUNT * 100
    ) {
      throw new Error("Enter a valid withdrawal amount.");
    }

    const repository = getRepository(context.khataId);
    const goal = repository.findById(goalId);

    if (!goal || goal.status === "archived") {
      throw new Error("Active savings goal not found.");
    }

    if (amountMinor > goal.savedAmountMinor) {
      throw new Error("Withdrawal exceeds saved amount.");
    }

    details = details || {};
    const account = getMovementAccount(context.khataId, details.accountId);

    if (goal.currency && goal.currency !== account.currency) {
      throw new Error("Savings account currency does not match the goal currency.");
    }

    const newSavedAmount = goal.savedAmountMinor - amountMinor;
    let ledgerEntry = null;

    try {
      ledgerEntry = createSavingsLedger(
        context, goal, account, amountMinor, "withdrawal", details
      );

      const updated = repository.update(goalId, {
        savedAmountMinor: newSavedAmount,
        status: "active"
      });

      if (!updated) {
        throw new Error("Unable to update savings goal.");
      }

      AppEvents.emit("savings:money-withdrawn", {
        goalId: goalId,
        amountMinor: amountMinor,
        khataId: context.khataId
      });

      return updated;
    } catch (error) {
      if (ledgerEntry) {
        getTransactionRepository(context.khataId).remove(ledgerEntry.id);
      }
      throw error;
    }
  }

  function getHistory(goalId) {
    const context = AppKhataContext.requireContext();
    const goal = getRepository(context.khataId).findById(goalId);

    if (!goal) {
      throw new Error("Savings goal not found.");
    }

    return getTransactionRepository(context.khataId)
      .findAll({ relatedRecordId: goalId })
      .filter(function (transaction) {
        return transaction.metadata &&
          transaction.metadata.source === "savings";
      })
      .sort(function (a, b) {
        return b.date.localeCompare(a.date);
      });
  }

  function update(goalId, changes) {
    const context = getContext("canManageSettings");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid goal update.");
    }

    const repository = getRepository(context.khataId);
    const goal = repository.findById(goalId);

    if (!goal) {
      throw new Error("Savings goal not found.");
    }

    const safeChanges = {};

    if (changes.name !== undefined) {
      if (!AppUtils.isNonEmptyString(changes.name)) {
        throw new Error("Goal name is required.");
      }

      safeChanges.name = changes.name.trim();
    }

    if (changes.targetAmount !== undefined) {
      const amount = Number(changes.targetAmount);

      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(AppUtils.toMinorUnits(amount))
      ) {
        throw new Error("Invalid target amount.");
      }

      safeChanges.targetAmountMinor =
        AppUtils.toMinorUnits(amount);
    }

    if (changes.targetDate !== undefined) {
      if (
        changes.targetDate !== null &&
        !AppUtils.isValidDate(changes.targetDate)
      ) {
        throw new Error("Invalid target date.");
      }

      safeChanges.targetDate = changes.targetDate;
    }

    if (changes.description !== undefined) {
      safeChanges.description = String(
        changes.description
      );
    }

    const targetAmount =
      safeChanges.targetAmountMinor !== undefined
        ? safeChanges.targetAmountMinor
        : goal.targetAmountMinor;

    const status = goal.savedAmountMinor >= targetAmount
      ? "completed"
      : "active";

    safeChanges.status = status;

    const updated = repository.update(
      goalId,
      safeChanges
    );

    AppEvents.emit("savings:goal-updated", {
      goalId: goalId,
      khataId: context.khataId
    });

    return updated;
  }

  function archive(goalId) {
    const context = getContext("canManageSettings");

    const repository = getRepository(context.khataId);
    const goal = repository.findById(goalId);

    if (!goal) {
      throw new Error("Savings goal not found.");
    }

    if (goal.savedAmountMinor > 0) {
      throw new Error("Withdraw or reassign the saved amount before archiving this goal.");
    }

    const updated = repository.update(goalId, {
      status: "archived",
      archivedAt: new Date().toISOString()
    });

    AppEvents.emit("savings:goal-archived", {
      goalId: goalId,
      khataId: context.khataId
    });

    return updated;
  }

  window.AppSavingsService = Object.freeze({
    create,
    getAll,
    getById,
    getProgress,
    addMoney,
    withdrawMoney,
    getHistory,
    update,
    archive
  });

})();
