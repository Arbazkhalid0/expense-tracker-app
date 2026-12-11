/* =========================================
   MY KHATA — DATA VALIDATION ENGINE
   ========================================= */

(function () {
  "use strict";

  function result(valid, errors = []) {
    return {
      valid: valid,
      errors: errors
    };
  }

  function validateRequired(data, fields) {
    const errors = [];

    fields.forEach(function (field) {
      const value = data[field];

      if (
        value === undefined ||
        value === null ||
        (typeof value === "string" && !value.trim())
      ) {
        errors.push(field + " is required.");
      }
    });

    return result(errors.length === 0, errors);
  }

  function validateUser(user) {
    if (!AppUtils.isObject(user)) {
      return result(false, ["Invalid user data."]);
    }

    const errors = [];

    if (!AppUtils.isNonEmptyString(user.id)) {
      errors.push("User ID is required.");
    }

    if (!AppUtils.isNonEmptyString(user.name)) {
      errors.push("User name is required.");
    }

    if (
      !AppUtils.isNonEmptyString(user.email) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)
    ) {
      errors.push("A valid email address is required.");
    }

    return result(errors.length === 0, errors);
  }

  function validateKhata(khata) {
    if (!AppUtils.isObject(khata)) {
      return result(false, ["Invalid Khata data."]);
    }

    const errors = [];

    if (!AppUtils.isNonEmptyString(khata.id)) {
      errors.push("Khata ID is required.");
    }

    if (!AppUtils.isNonEmptyString(khata.name)) {
      errors.push("Khata name is required.");
    }

    if (!AppConfig.KHATA.TYPES.includes(khata.type)) {
      errors.push("Invalid Khata type.");
    }

    if (!AppUtils.isNonEmptyString(khata.ownerId)) {
      errors.push("Khata owner ID is required.");
    }

    return result(errors.length === 0, errors);
  }

  function validateTransaction(transaction) {
    if (!AppUtils.isObject(transaction)) {
      return result(false, ["Invalid transaction data."]);
    }

    const errors = [];

    const requiredFields = [
      "id",
      "khataId",
      "createdBy",
      "type",
      "amount",
      "date"
    ];

    const requiredResult = validateRequired(
      transaction,
      requiredFields
    );

    errors.push(...requiredResult.errors);

    if (
      transaction.type &&
      !AppConfig.TRANSACTION.TYPES.includes(
        transaction.type
      )
    ) {
      errors.push("Invalid transaction type.");
    }

    if (
      transaction.amount !== undefined &&
      transaction.amount !== null
    ) {
      const amountResult = AppUtils.validateAmount(
        transaction.amount
      );

      if (!amountResult.valid) {
        errors.push(amountResult.message);
      }
    }

    if (
      transaction.date &&
      !AppUtils.isValidDate(transaction.date)
    ) {
      errors.push("Invalid transaction date.");
    }

    return result(errors.length === 0, errors);
  }

  function validateAccount(account) {
    if (!AppUtils.isObject(account)) {
      return result(false, ["Invalid account data."]);
    }

    const errors = [];

    [
      "id",
      "khataId",
      "name",
      "type"
    ].forEach(function (field) {
      if (!AppUtils.isNonEmptyString(account[field])) {
        errors.push(field + " is required.");
      }
    });

    if (
      account.balance !== undefined &&
      !AppUtils.isValidNumber(account.balance)
    ) {
      errors.push("Invalid account balance.");
    }

    return result(errors.length === 0, errors);
  }

  function validateCategory(category) {
    if (!AppUtils.isObject(category)) {
      return result(false, ["Invalid category data."]);
    }

    const errors = [];

    [
      "id",
      "khataId",
      "name",
      "type"
    ].forEach(function (field) {
      if (!AppUtils.isNonEmptyString(category[field])) {
        errors.push(field + " is required.");
      }
    });

    if (
      category.type &&
      !["income", "expense"].includes(category.type)
    ) {
      errors.push("Invalid category type.");
    }

    return result(errors.length === 0, errors);
  }

  window.AppValidator = Object.freeze({
    validateRequired,
    validateUser,
    validateKhata,
    validateTransaction,
    validateAccount,
    validateCategory
  });

})();
