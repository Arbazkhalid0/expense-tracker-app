/* =========================================
   MY KHATA — LOAN MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  const DIRECTIONS = ["borrowed", "lent"];

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getRepository(khataId) {
    return AppRepositories.forKhata(
      "loans",
      khataId
    );
  }

  function validateLoan(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid loan information.");
    }

    if (!DIRECTIONS.includes(data.direction)) {
      throw new Error("Select borrowed or lent.");
    }

    if (!AppUtils.isNonEmptyString(data.personName)) {
      throw new Error("Person name is required.");
    }

    const amount = Number(data.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(amount))
    ) {
      throw new Error("Enter a valid loan amount.");
    }

    if (
      data.startDate &&
      !AppUtils.isValidDate(data.startDate)
    ) {
      throw new Error("Invalid start date.");
    }

    if (
      data.dueDate &&
      !AppUtils.isValidDate(data.dueDate)
    ) {
      throw new Error("Invalid due date.");
    }

    return true;
  }

  function create(data) {
    const context = getContext("canAddTransactions");

    validateLoan(data);

    const loan = AppModels.createLoan({
      khataId: context.khataId,
      createdBy: context.user.id,
      direction: data.direction,
      personName: data.personName.trim(),
      amountMinor: AppUtils.toMinorUnits(data.amount),
      currency: data.currency || context.khata.currency || "PKR",
      startDate: data.startDate || AppUtils.getToday(),
      dueDate: data.dueDate || null,
      description: data.description || ""
    });

    const saved = getRepository(
      context.khataId
    ).insert(loan);

    AppEvents.emit("loan:created", {
      loanId: saved.id,
      direction: saved.direction,
      khataId: context.khataId
    });

    return saved;
  }

  function getAll(direction, includeSettled) {
    const context = AppKhataContext.requireContext();

    if (
      direction !== undefined &&
      !DIRECTIONS.includes(direction)
    ) {
      throw new Error("Invalid loan direction.");
    }

    let loans = getRepository(
      context.khataId
    ).findAll();

    if (direction) {
      loans = loans.filter(function (loan) {
        return loan.direction === direction;
      });
    }

    if (includeSettled !== true) {
      loans = loans.filter(function (loan) {
        return loan.status === "active";
      });
    }

    return loans;
  }

  function getById(loanId) {
    const context = AppKhataContext.requireContext();

    return getRepository(
      context.khataId
    ).findById(loanId);
  }

  function getBalance(loanId) {
    const loan = getById(loanId);

    if (!loan) {
      throw new Error("Loan not found.");
    }

    const remainingMinor =
      loan.amountMinor - loan.settledAmountMinor;

    return {
      loanId: loan.id,
      direction: loan.direction,
      totalMinor: loan.amountMinor,
      settledMinor: loan.settledAmountMinor,
      remainingMinor: remainingMinor,
      isSettled: remainingMinor === 0
    };
  }

  function recordPayment(loanId, amount, details) {
    const context = getContext("canAddTransactions");

    const value = Number(amount);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(value))
    ) {
      throw new Error("Enter a valid payment amount.");
    }

    const repository = getRepository(context.khataId);
    const loan = repository.findById(loanId);

    if (!loan || loan.status !== "active") {
      throw new Error("Active loan not found.");
    }

    const amountMinor = AppUtils.toMinorUnits(value);

    const remainingMinor =
      loan.amountMinor - loan.settledAmountMinor;

    if (amountMinor > remainingMinor) {
      throw new Error("Payment exceeds remaining loan balance.");
    }

    details = details || {};

    const payment = {
      id: AppUtils.generateId("loan-payment"),
      loanId: loanId,
      khataId: context.khataId,
      createdBy: context.user.id,
      amountMinor: amountMinor,
      date: details.date || AppUtils.getToday(),
      note: details.note || "",
      createdAt: new Date().toISOString()
    };

    if (!AppUtils.isValidDate(payment.date)) {
      throw new Error("Invalid payment date.");
    }

    const newSettledAmount =
      loan.settledAmountMinor + amountMinor;

    const isSettled =
      newSettledAmount === loan.amountMinor;

    const updated = repository.update(loanId, {
      settledAmountMinor: newSettledAmount,
      status: isSettled ? "settled" : "active"
    });

    const payments = Array.isArray(loan.payments)
      ? loan.payments
      : [];

    try {
      const saved = repository.update(loanId, {
        payments: payments.concat(payment)
      });

      AppEvents.emit("loan:payment-recorded", {
        loanId: loanId,
        amountMinor: amountMinor,
        khataId: context.khataId
      });

      if (isSettled) {
        AppEvents.emit("loan:settled", {
          loanId: loanId,
          khataId: context.khataId
        });
      }

      return saved;
    } catch (error) {
      repository.update(loanId, {
        settledAmountMinor: loan.settledAmountMinor,
        status: loan.status
      });

      throw error;
    }
  }

  function getPaymentHistory(loanId) {
    const loan = getById(loanId);

    if (!loan) {
      throw new Error("Loan not found.");
    }

    return (loan.payments || []).slice().sort(
      function (a, b) {
        return a.date.localeCompare(b.date);
      }
    );
  }

  function update(loanId, changes) {
    const context = getContext("canManageSettings");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid loan update.");
    }

    const repository = getRepository(context.khataId);
    const loan = repository.findById(loanId);

    if (!loan) {
      throw new Error("Loan not found.");
    }

    const safeChanges = {};

    if (changes.personName !== undefined) {
      if (!AppUtils.isNonEmptyString(changes.personName)) {
        throw new Error("Person name is required.");
      }

      safeChanges.personName = changes.personName.trim();
    }

    if (changes.dueDate !== undefined) {
      if (
        changes.dueDate !== null &&
        !AppUtils.isValidDate(changes.dueDate)
      ) {
        throw new Error("Invalid due date.");
      }

      safeChanges.dueDate = changes.dueDate;
    }

    if (changes.description !== undefined) {
      safeChanges.description = String(changes.description);
    }

    if (changes.amount !== undefined) {
      const amount = Number(changes.amount);
      const amountMinor = AppUtils.toMinorUnits(amount);

      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(amountMinor) ||
        amountMinor < loan.settledAmountMinor
      ) {
        throw new Error("Invalid loan amount.");
      }

      safeChanges.amountMinor = amountMinor;
      safeChanges.status =
        amountMinor === loan.settledAmountMinor
          ? "settled"
          : "active";
    }

    const updated = repository.update(
      loanId,
      safeChanges
    );

    AppEvents.emit("loan:updated", {
      loanId: loanId,
      khataId: context.khataId
    });

    return updated;
  }

  function archive(loanId) {
    const context = getContext("canManageSettings");

    const repository = getRepository(context.khataId);
    const loan = repository.findById(loanId);

    if (!loan) {
      throw new Error("Loan not found.");
    }

    const updated = repository.update(loanId, {
      status: "archived",
      archivedAt: new Date().toISOString()
    });

    AppEvents.emit("loan:archived", {
      loanId: loanId,
      khataId: context.khataId
    });

    return updated;
  }

  function getSummary() {
    const loans = getAll(undefined, true);

    let borrowedMinor = 0;
    let lentMinor = 0;
    let borrowedRemainingMinor = 0;
    let lentRemainingMinor = 0;

    loans.forEach(function (loan) {
      const remaining =
        loan.amountMinor - loan.settledAmountMinor;

      if (loan.direction === "borrowed") {
        borrowedMinor += loan.amountMinor;
        borrowedRemainingMinor += remaining;
      }

      if (loan.direction === "lent") {
        lentMinor += loan.amountMinor;
        lentRemainingMinor += remaining;
      }
    });

    return {
      totalBorrowedMinor: borrowedMinor,
      totalLentMinor: lentMinor,
      borrowedRemainingMinor: borrowedRemainingMinor,
      lentRemainingMinor: lentRemainingMinor
    };
  }

  window.AppLoanService = Object.freeze({
    create,
    getAll,
    getById,
    getBalance,
    recordPayment,
    getPaymentHistory,
    update,
    archive,
    getSummary
  });

})();
