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

  function addMoney(goalId, amount) {
    const context = getContext("canAddTransactions");

    const value = Number(amount);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(value))
    ) {
      throw new Error("Enter a valid savings amount.");
    }

    const repository = getRepository(context.khataId);
    const goal = repository.findById(goalId);

    if (!goal || goal.status !== "active") {
      throw new Error("Active savings goal not found.");
    }

    const amountMinor = AppUtils.toMinorUnits(value);
    const newSavedAmount =
      goal.savedAmountMinor + amountMinor;

    if (!Number.isSafeInteger(newSavedAmount)) {
      throw new Error("Savings amount exceeds the allowed limit.");
    }

    const updated = repository.update(goalId, {
      savedAmountMinor: newSavedAmount,
      status: newSavedAmount >= goal.targetAmountMinor
        ? "completed"
        : "active"
    });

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
  }

  function withdrawMoney(goalId, amount) {
    const context = getContext("canAddTransactions");

    const value = Number(amount);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(value))
    ) {
      throw new Error("Enter a valid withdrawal amount.");
    }

    const repository = getRepository(context.khataId);
    const goal = repository.findById(goalId);

    if (!goal) {
      throw new Error("Savings goal not found.");
    }

    const amountMinor = AppUtils.toMinorUnits(value);

    if (amountMinor > goal.savedAmountMinor) {
      throw new Error("Withdrawal exceeds saved amount.");
    }

    const newSavedAmount =
      goal.savedAmountMinor - amountMinor;

    const updated = repository.update(goalId, {
      savedAmountMinor: newSavedAmount,
      status: "active"
    });

    AppEvents.emit("savings:money-withdrawn", {
      goalId: goalId,
      amountMinor: amountMinor,
      khataId: context.khataId
    });

    return updated;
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
    update,
    archive
  });

})();
