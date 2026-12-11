/* =========================================
   MY KHATA — BUDGET MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  const PERIODS = [
    "weekly",
    "monthly",
    "yearly",
    "custom"
  ];

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getRepository(khataId) {
    return AppRepositories.forKhata(
      "budgets",
      khataId
    );
  }

  function validateBudget(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid budget information.");
    }

    if (!AppUtils.isNonEmptyString(data.name)) {
      throw new Error("Budget name is required.");
    }

    if (!PERIODS.includes(data.period || "monthly")) {
      throw new Error("Invalid budget period.");
    }

    const amount = Number(data.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(amount))
    ) {
      throw new Error("Enter a valid budget amount.");
    }

    if (
      data.startDate &&
      !AppUtils.isValidDate(data.startDate)
    ) {
      throw new Error("Invalid budget start date.");
    }

    if (
      data.endDate &&
      !AppUtils.isValidDate(data.endDate)
    ) {
      throw new Error("Invalid budget end date.");
    }

    if (
      data.startDate &&
      data.endDate &&
      data.endDate < data.startDate
    ) {
      throw new Error("End date cannot be before start date.");
    }

    return true;
  }

  function create(data) {
    const context = getContext("canManageSettings");

    validateBudget(data);

    if (data.categoryId) {
      const category = AppRepositories.forKhata(
        "categories",
        context.khataId
      ).findById(data.categoryId);

      if (
        !category ||
        category.isActive !== true ||
        category.type !== "expense"
      ) {
        throw new Error("Select a valid expense category.");
      }
    }

    const budget = AppModels.createBudget({
      khataId: context.khataId,
      createdBy: context.user.id,
      name: data.name.trim(),
      categoryId: data.categoryId || null,
      amountMinor: AppUtils.toMinorUnits(data.amount),
      period: data.period || "monthly",
      startDate: data.startDate || AppUtils.getToday(),
      endDate: data.endDate || null
    });

    const saved = getRepository(
      context.khataId
    ).insert(budget);

    AppEvents.emit("budget:created", {
      budgetId: saved.id,
      khataId: context.khataId
    });

    return saved;
  }

  function getAll(includeInactive) {
    const context = AppKhataContext.requireContext();

    let budgets = getRepository(
      context.khataId
    ).findAll();

    if (includeInactive !== true) {
      budgets = budgets.filter(function (budget) {
        return budget.isActive === true;
      });
    }

    return budgets;
  }

  function getById(budgetId) {
    const context = AppKhataContext.requireContext();

    return getRepository(
      context.khataId
    ).findById(budgetId);
  }

  function update(budgetId, changes) {
    const context = getContext("canManageSettings");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid budget update.");
    }

    const repository = getRepository(context.khataId);
    const existing = repository.findById(budgetId);

    if (!existing) {
      throw new Error("Budget not found.");
    }

    const safeChanges = {};

    if (changes.name !== undefined) {
      if (!AppUtils.isNonEmptyString(changes.name)) {
        throw new Error("Budget name is required.");
      }

      safeChanges.name = changes.name.trim();
    }

    if (changes.amount !== undefined) {
      const amount = Number(changes.amount);

      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(AppUtils.toMinorUnits(amount))
      ) {
        throw new Error("Invalid budget amount.");
      }

      safeChanges.amountMinor = AppUtils.toMinorUnits(amount);
    }

    if (changes.categoryId !== undefined) {
      if (changes.categoryId !== null) {
        const category = AppRepositories.forKhata(
          "categories",
          context.khataId
        ).findById(changes.categoryId);

        if (
          !category ||
          category.isActive !== true ||
          category.type !== "expense"
        ) {
          throw new Error("Invalid expense category.");
        }
      }

      safeChanges.categoryId = changes.categoryId;
    }

    if (changes.period !== undefined) {
      if (!PERIODS.includes(changes.period)) {
        throw new Error("Invalid budget period.");
      }

      safeChanges.period = changes.period;
    }

    ["startDate", "endDate"].forEach(function (field) {
      if (changes[field] !== undefined) {
        if (
          changes[field] !== null &&
          !AppUtils.isValidDate(changes[field])
        ) {
          throw new Error("Invalid " + field + ".");
        }

        safeChanges[field] = changes[field];
      }
    });

    const startDate =
      safeChanges.startDate !== undefined
        ? safeChanges.startDate
        : existing.startDate;

    const endDate =
      safeChanges.endDate !== undefined
        ? safeChanges.endDate
        : existing.endDate;

    if (endDate && endDate < startDate) {
      throw new Error("End date cannot be before start date.");
    }

    const updated = repository.update(
      budgetId,
      safeChanges
    );

    AppEvents.emit("budget:updated", {
      budgetId: budgetId,
      khataId: context.khataId
    });

    return updated;
  }

  function getDateRange(budget) {
    const today = AppUtils.getToday();
    const date = new Date(today + "T00:00:00");

    if (budget.period === "custom") {
      return {
        start: budget.startDate,
        end: budget.endDate || today
      };
    }

    if (budget.period === "weekly") {
      const day = date.getDay();
      const difference = day === 0 ? 6 : day - 1;

      const start = new Date(date);
      start.setDate(date.getDate() - difference);

      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      return {
        start: AppUtils.getDateString(start),
        end: AppUtils.getDateString(end)
      };
    }

    if (budget.period === "yearly") {
      return {
        start: date.getFullYear() + "-01-01",
        end: date.getFullYear() + "-12-31"
      };
    }

    return {
      start: date.getFullYear() + "-" +
        String(date.getMonth() + 1).padStart(2, "0") + "-01",
      end: AppUtils.getDateString(
        new Date(
          date.getFullYear(),
          date.getMonth() + 1,
          0
        )
      )
    };
  }

  function getProgress(budgetId) {
    const context = AppKhataContext.requireContext();

    const budget = getRepository(
      context.khataId
    ).findById(budgetId);

    if (!budget) {
      throw new Error("Budget not found.");
    }

    const range = getDateRange(budget);

    const transactions = AppRepositories.forKhata(
      "transactions",
      context.khataId
    ).findAll();

    let spentMinor = 0;

    transactions.forEach(function (transaction) {
      if (
        transaction.type !== "expense" ||
        transaction.date < range.start ||
        transaction.date > range.end
      ) {
        return;
      }

      if (
        budget.categoryId &&
        transaction.categoryId !== budget.categoryId
      ) {
        return;
      }

      spentMinor += transaction.amountMinor;
    });

    const remainingMinor =
      budget.amountMinor - spentMinor;

    const percentage = budget.amountMinor > 0
      ? Math.round(
          (spentMinor / budget.amountMinor) * 100
        )
      : 0;

    return {
      budgetId: budget.id,
      limitMinor: budget.amountMinor,
      spentMinor: spentMinor,
      remainingMinor: remainingMinor,
      percentage: percentage,
      exceeded: spentMinor > budget.amountMinor,
      range: range
    };
  }

  function archive(budgetId) {
    const context = getContext("canManageSettings");

    const repository = getRepository(context.khataId);
    const budget = repository.findById(budgetId);

    if (!budget) {
      throw new Error("Budget not found.");
    }

    const updated = repository.update(
      budgetId,
      {
        isActive: false,
        archivedAt: new Date().toISOString()
      }
    );

    AppEvents.emit("budget:archived", {
      budgetId: budgetId,
      khataId: context.khataId
    });

    return updated;
  }

  window.AppBudgetService = Object.freeze({
    create,
    getAll,
    getById,
    update,
    getProgress,
    archive
  });

})();
