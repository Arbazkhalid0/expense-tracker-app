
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
    return AppRepositories.forKhata("loans", khataId);
  }

  function getTransactionRepository(khataId) {
    return AppRepositories.forKhata("transactions", khataId);
  }

  function validateAmount(value, message) {
    const amount = Number(value);
    const minor = AppUtils.toMinorUnits(amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(minor) ||
      minor <= 0
    ) {
      throw new Error(message);
    }

    return minor;
  }

  function getActiveAccount(khataId, accountId) {
    if (!AppUtils.isNonEmptyString(accountId)) {
      throw new Error("Select a payment account.");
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

    validateAmount(data.amount, "Enter a valid loan amount.");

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

  // Create a financial ledger entry without treating
  // a loan as ordinary income or expense.
  function createLedgerMovement(context, data) {
    const transaction = AppModels.createTransaction({
      khataId: context.khataId,
      createdBy: context.user.id,
      type: data.type,
      amountMinor: data.amountMinor,
      currency: data.currency,
      accountId: data.accountId,
      date: data.date,
      title: data.title,
      description: data.description || "",
      relatedRecordId: data.relatedRecordId
    });

    transaction.metadata = {
      source: "loan",
      movement: data.movement,
      loanId: data.loanId,
      accountEffect: data.accountEffect
    };

    return getTransactionRepository(
      context.khataId
    ).insert(transaction);
  }

  function create(data) {
    const context = getContext("canAddTransactions");

    validateLoan(data);

    const account = getActiveAccount(
      context.khataId,
      data.accountId
    );

    const amountMinor = AppUtils.toMinorUnits(data.amount);

    const loan = AppModels.createLoan({
      khataId: context.khataId,
      createdBy: context.user.id,
      direction: data.direction,
      personName: data.personName.trim(),
      phone: data.phone || "",
      amountMinor: amountMinor,
      currency: account.currency,
      startDate: data.startDate || AppUtils.getToday(),
      dueDate: data.dueDate || null,
      description: data.description || ""
    });

    loan.accountId = account.id;

    const loanRepository = getRepository(context.khataId);
    const saved = loanRepository.insert(loan);

    try {
      createLedgerMovement(context, {
        type: "loan",
        movement: data.direction,
        accountEffect: data.direction === "borrowed" ? "in" : "out",
        loanId: saved.id,
        relatedRecordId: saved.id,
        accountId: account.id,
        amountMinor: amountMinor,
        currency: account.currency,
        date: saved.startDate,
        title: data.direction === "borrowed"
          ? "Money Borrowed"
          : "Money Lent",
        description: saved.personName
      });
    } catch (error) {
      loanRepository.remove(saved.id);
      throw error;
    }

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

    let loans = getRepository(context.khataId).findAll();

    if (direction) {
      loans = loans.filter(function (loan) {
        return loan.direction === direction;
      });
    }

    loans = loans.filter(function (loan) {
      return loan.status !== "archived";
    });

    if (includeSettled !== true) {
      loans = loans.filter(function (loan) {
        return loan.status === "active";
      });
    }

    return loans;
  }

  function getById(loanId) {
    const context = AppKhataContext.requireContext();

    return getRepository(context.khataId).findById(loanId);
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
    const amountMinor = validateAmount(
      amount,
      "Enter a valid payment amount."
    );

    const repository = getRepository(context.khataId);
    const loan = repository.findById(loanId);

    if (!loan || loan.status !== "active") {
      throw new Error("Active loan not found.");
    }

    const remainingMinor =
      loan.amountMinor - loan.settledAmountMinor;

    if (amountMinor > remainingMinor) {
      throw new Error("Payment exceeds remaining loan balance.");
    }

    details = details || {};

    const account = getActiveAccount(
      context.khataId,
      details.accountId
    );

    if (account.currency !== loan.currency) {
      throw new Error(
        "Payment account currency does not match loan currency."
      );
    }

    const paymentDate = details.date || AppUtils.getToday();

    if (!AppUtils.isValidDate(paymentDate)) {
      throw new Error("Invalid payment date.");
    }

    const payment = {
      id: AppUtils.generateId("loan-payment"),
      loanId: loanId,
      khataId: context.khataId,
      createdBy: context.user.id,
      accountId: account.id,
      amountMinor: amountMinor,
      date: paymentDate,
      note: details.note || "",
      createdAt: new Date().toISOString()
    };

    const newSettledAmount =
      loan.settledAmountMinor + amountMinor;

    const isSettled =
      newSettledAmount === loan.amountMinor;

    // Borrowed repayment = money leaves account.
    // Lent repayment = money enters account.
    const movement = loan.direction === "borrowed"
      ? "borrowed-repayment"
      : "lent-repayment";

    let ledgerEntry = null;

    try {
      ledgerEntry = createLedgerMovement(context, {
        type: "repayment",
        movement: movement,
        accountEffect: loan.direction === "borrowed" ? "out" : "in",
        loanId: loanId,
        relatedRecordId: payment.id,
        accountId: account.id,
        amountMinor: amountMinor,
        currency: account.currency,
        date: paymentDate,
        title: loan.direction === "borrowed"
          ? "Loan Repayment"
          : "Loan Amount Received",
        description: loan.personName
      });

      const payments = Array.isArray(loan.payments)
        ? loan.payments
        : [];

      const updated = repository.update(loanId, {
        settledAmountMinor: newSettledAmount,
        status: isSettled ? "settled" : "active",
        payments: payments.concat(payment)
      });

      if (!updated) {
        throw new Error("Unable to update loan payment.");
      }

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

      return updated;

    } catch (error) {
      if (ledgerEntry) {
        getTransactionRepository(context.khataId)
          .remove(ledgerEntry.id);
      }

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

    if (loan.status === "archived") {
      throw new Error("Archived loans cannot be edited.");
    }

    const safeChanges = {};

    if (changes.personName !== undefined) {
      if (!AppUtils.isNonEmptyString(changes.personName)) {
        throw new Error("Person name is required.");
      }
      safeChanges.personName = changes.personName.trim();
    }

    if (changes.phone !== undefined) {
      safeChanges.phone = String(changes.phone || "").trim();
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

    let updatedLedger = null;
    let previousLedger = null;

    if (changes.amount !== undefined) {
      const amountMinor = validateAmount(
        changes.amount,
        "Invalid loan amount."
      );

      if (amountMinor < loan.settledAmountMinor) {
        throw new Error(
          "Loan amount cannot be less than the amount already settled."
        );
      }

      const ledgerRepository = getTransactionRepository(context.khataId);
      const originalLedger = ledgerRepository.findAll({
        relatedRecordId: loan.id
      }).find(function (item) {
        return item.type === "loan" &&
          item.metadata &&
          item.metadata.source === "loan";
      });

      if (!originalLedger) {
        throw new Error("Original loan ledger entry was not found.");
      }

      previousLedger = originalLedger;
      updatedLedger = ledgerRepository.update(originalLedger.id, {
        amountMinor: amountMinor
      });

      if (!updatedLedger) {
        throw new Error("Unable to update the loan ledger entry.");
      }

      safeChanges.amountMinor = amountMinor;
      safeChanges.status =
        amountMinor === loan.settledAmountMinor
          ? "settled"
          : "active";
    }

    let updated;
    try {
      updated = repository.update(loanId, safeChanges);
      if (!updated) {
        throw new Error("Unable to update loan.");
      }
    } catch (error) {
      if (updatedLedger && previousLedger) {
        getTransactionRepository(context.khataId).update(
          previousLedger.id,
          { amountMinor: previousLedger.amountMinor }
        );
      }
      throw error;
    }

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

    if (loan.amountMinor > loan.settledAmountMinor) {
      throw new Error("Settle the remaining loan balance before archiving.");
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
