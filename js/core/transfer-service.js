/* =========================================
   MY KHATA — ACCOUNT TRANSFER SERVICE
   ========================================= */

(function () {
  "use strict";

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getRepository(khataId) {
    return AppRepositories.forKhata(
      "transactions",
      khataId
    );
  }

  function validateTransfer(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid transfer information.");
    }

    if (!AppUtils.isNonEmptyString(data.fromAccountId)) {
      throw new Error("Source account is required.");
    }

    if (!AppUtils.isNonEmptyString(data.toAccountId)) {
      throw new Error("Destination account is required.");
    }

    if (data.fromAccountId === data.toAccountId) {
      throw new Error("Both accounts cannot be the same.");
    }

    const amount = Number(data.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(AppUtils.toMinorUnits(amount))
    ) {
      throw new Error("Enter a valid transfer amount.");
    }

    if (
      data.date &&
      !AppUtils.isValidDate(data.date)
    ) {
      throw new Error("Invalid transfer date.");
    }

    return true;
  }

  function create(data) {
    const context = getContext("canAddTransactions");

    validateTransfer(data);

    const accountRepository = AppRepositories.forKhata(
      "accounts",
      context.khataId
    );

    const source = accountRepository.findById(
      data.fromAccountId
    );

    const destination = accountRepository.findById(
      data.toAccountId
    );

    if (!source || !source.isActive) {
      throw new Error("Source account is unavailable.");
    }

    if (!destination || !destination.isActive) {
      throw new Error("Destination account is unavailable.");
    }

    if (source.currency !== destination.currency) {
      throw new Error(
        "Transfers between different currencies are not supported yet."
      );
    }

    const amountMinor = AppUtils.toMinorUnits(data.amount);

    const sourceBalance = AppAccountService.getBalance(
      source.id
    );

    if (sourceBalance.balanceMinor < amountMinor) {
      throw new Error("Insufficient account balance.");
    }

    const repository = getRepository(context.khataId);

    const transferId = AppUtils.generateId("transfer");
    const now = new Date().toISOString();

    const common = {
      khataId: context.khataId,
      createdBy: context.user.id,
      amountMinor: amountMinor,
      currency: source.currency,
      date: data.date || AppUtils.getToday(),
      title: data.title || "Account Transfer",
      description: data.description || "",
      relatedRecordId: transferId
    };

    const outgoing = AppModels.createTransaction(
      Object.assign({}, common, {
        type: "transfer",
        accountId: source.id,
        destinationAccountId: destination.id
      })
    );

    const incoming = AppModels.createTransaction(
      Object.assign({}, common, {
        type: "transfer",
        accountId: destination.id,
        destinationAccountId: source.id
      })
    );

    outgoing.metadata = {
      transferId: transferId,
      direction: "outgoing",
      relatedTransactionId: incoming.id
    };

    incoming.metadata = {
      transferId: transferId,
      direction: "incoming",
      relatedTransactionId: outgoing.id
    };

    let savedOutgoing = null;

    try {
      savedOutgoing = repository.insert(outgoing);
      repository.insert(incoming);
    } catch (error) {
      if (savedOutgoing) {
        repository.remove(savedOutgoing.id);
      }

      throw error;
    }

    AppEvents.emit("transfer:created", {
      transferId: transferId,
      fromAccountId: source.id,
      toAccountId: destination.id,
      amountMinor: amountMinor,
      khataId: context.khataId
    });

    return {
      transferId: transferId,
      outgoing: outgoing,
      incoming: incoming
    };
  }

  function getAll() {
    const context = AppKhataContext.requireContext();

    return getRepository(context.khataId)
      .findAll({
        type: "transfer"
      })
      .filter(function (transaction) {
        return transaction.metadata &&
          transaction.metadata.direction === "outgoing";
      })
      .sort(function (a, b) {
        return b.date.localeCompare(a.date);
      });
  }

  function getById(transferId) {
    const context = AppKhataContext.requireContext();

    const transfers = getAll();

    return transfers.find(function (transfer) {
      return transfer.relatedRecordId === transferId;
    }) || null;
  }

  window.AppTransferService = Object.freeze({
    create,
    getAll,
    getById
  });

})();
