/* =========================================
   MY KHATA — CORE UTILITIES
   ========================================= */

(function () {
  "use strict";

  function generateId(prefix = "mk") {
    let uniquePart;

    if (
      window.crypto &&
      typeof window.crypto.randomUUID === "function"
    ) {
      uniquePart = window.crypto.randomUUID();
    } else {
      uniquePart =
        Date.now().toString(36) +
        Math.random().toString(36).slice(2) +
        Math.random().toString(36).slice(2);
    }

    return prefix + "_" + uniquePart;
  }

  function clone(data) {
    if (data === undefined) return undefined;

    if (typeof structuredClone === "function") {
      return structuredClone(data);
    }

    return JSON.parse(JSON.stringify(data));
  }

  function isValidNumber(value) {
    return (
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value))
    );
  }

  function validateAmount(amount) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      return {
        valid: false,
        message: "Amount must be a valid number."
      };
    }

    if (value <= 0) {
      return {
        valid: false,
        message: "Amount must be greater than zero."
      };
    }

    if (
      value > window.AppConfig.TRANSACTION.MAX_AMOUNT
    ) {
      return {
        valid: false,
        message: "Amount exceeds the allowed limit."
      };
    }

    return {
      valid: true,
      value: value
    };
  }

  function toMinorUnits(amount) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      throw new Error("Invalid financial amount.");
    }

    return Math.round(value * 100);
  }

  function fromMinorUnits(amount) {
    const value = Number(amount);

    if (!Number.isSafeInteger(value)) {
      throw new Error("Invalid minor currency amount.");
    }

    return value / 100;
  }

  function formatCurrency(
    amount,
    currency = window.AppConfig.DEFAULT_CURRENCY,
    language = window.AppConfig.DEFAULT_LANGUAGE
  ) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      return "";
    }

    return new Intl.NumberFormat(language, {
      style: "currency",
      currency: currency,
      maximumFractionDigits: 2
    }).format(value);
  }

  function getToday() {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");
    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return year + "-" + month + "-" + day;
  }

  function isValidDate(dateString) {
    if (
      typeof dateString !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ) {
      return false;
    }

    const date = new Date(
      dateString + "T00:00:00"
    );

    return (
      !Number.isNaN(date.getTime()) &&
      getDateString(date) === dateString
    );
  }

  function getDateString(date) {
    const year = date.getFullYear();
    const month = String(
      date.getMonth() + 1
    ).padStart(2, "0");
    const day = String(
      date.getDate()
    ).padStart(2, "0");

    return year + "-" + month + "-" + day;
  }

  function isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }

  function isNonEmptyString(value) {
    return (
      typeof value === "string" &&
      value.trim().length > 0
    );
  }

  window.AppUtils = Object.freeze({
    generateId,
    clone,
    isValidNumber,
    validateAmount,
    toMinorUnits,
    fromMinorUnits,
    formatCurrency,
    getToday,
    getDateString,
    isValidDate,
    isObject,
    isNonEmptyString
  });

})();
