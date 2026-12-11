/* =========================================
   MY KHATA — AUTHENTICATION SERVICE
   ========================================= */

(function () {
  "use strict";

  function normalizeEmail(email) {
    if (typeof email !== "string") {
      return "";
    }

    return email.trim().toLowerCase();
  }

  function validateCredentials(email, password) {
    const normalizedEmail = normalizeEmail(email);
    const errors = [];

    if (
      !normalizedEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      errors.push("Enter a valid email address.");
    }

    if (
      typeof password !== "string" ||
      password.length < 8
    ) {
      errors.push("Password must contain at least 8 characters.");
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  function isBackendAvailable() {
    return Boolean(
      window.AppAuthProvider &&
      typeof window.AppAuthProvider.signUp === "function" &&
      typeof window.AppAuthProvider.signIn === "function" &&
      typeof window.AppAuthProvider.signOut === "function"
    );
  }

  async function signUp(details) {
    if (!isBackendAvailable()) {
      throw new Error(
        "Account registration is not available yet. Backend setup is required."
      );
    }

    details = details || {};

    const name = String(details.name || "").trim();
    const email = normalizeEmail(details.email);
    const password = details.password;

    if (!name) {
      throw new Error("Name is required.");
    }

    const validation = validateCredentials(
      email,
      password
    );

    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }

    const result = await window.AppAuthProvider.signUp({
      name: name,
      email: email,
      password: password
    });

    if (!result || !result.user) {
      throw new Error("Registration could not be completed.");
    }

    return result;
  }

  async function signIn(email, password) {
    if (!isBackendAvailable()) {
      throw new Error(
        "Login is not available yet. Backend setup is required."
      );
    }

    const normalizedEmail = normalizeEmail(email);

    const validation = validateCredentials(
      normalizedEmail,
      password
    );

    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }

    const result = await window.AppAuthProvider.signIn({
      email: normalizedEmail,
      password: password
    });

    if (!result || !result.user) {
      throw new Error("Login failed.");
    }

    return result;
  }

  async function signOut() {
    if (!isBackendAvailable()) {
      throw new Error(
        "Authentication provider is not connected."
      );
    }

    await window.AppAuthProvider.signOut();

    AppSession.end();

    return true;
  }

  function getCurrentUser() {
    return AppSession.getCurrentUser();
  }

  window.AppAuth = Object.freeze({
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    getCurrentUser: getCurrentUser,
    validateCredentials: validateCredentials,
    isBackendAvailable: isBackendAvailable
  });

})();
