/* My Khata — validated Supabase account actions. Local finance identity is intentionally separate. */
(function () {
  "use strict";

  function normalizeEmail(value) { return typeof value === "string" ? value.trim().toLowerCase() : ""; }
  function validateCredentials(email, password, minimumPasswordLength) {
    const errors = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email))) errors.push("Enter a valid email address.");
    const minimum = Number.isInteger(minimumPasswordLength) ? minimumPasswordLength : 1;
    if (typeof password !== "string" || password.length < minimum) {
      errors.push(minimum > 1 ? "Password must contain at least " + minimum + " characters." : "Enter your password.");
    }
    return { valid: errors.length === 0, errors };
  }
  function provider() {
    if (!window.AppAuthProvider) throw new Error("Account service is unavailable. Refresh the page and try again.");
    return window.AppAuthProvider;
  }
  async function signUp(details) {
    const name = String(details && details.name || "").trim();
    const email = normalizeEmail(details && details.email);
    if (name.length < 2 || name.length > 80) throw new Error("Name must be between 2 and 80 characters.");
    const check = validateCredentials(email, details && details.password, 10);
    if (!check.valid) throw new Error(check.errors.join(" "));
    return provider().signUp({ name, email, password: details.password });
  }
  async function signIn(email, password) {
    const normalized = normalizeEmail(email);
    const check = validateCredentials(normalized, password, 1);
    if (!check.valid) throw new Error(check.errors.join(" "));
    return provider().signIn({ email: normalized, password });
  }
  async function signOut() { await provider().signOut(); return true; }
  async function getAccountUser() { const session = await provider().getSession(); return session && session.user || null; }
  async function activateAccount(user) {
    if (!window.AppAuthSessionBridge) throw new Error("Account session integration is not ready. Refresh the page.");
    return window.AppAuthSessionBridge.activate(user);
  }
  function syncLocalProfile(user, profile) {
    return !!(window.AppAuthSessionBridge && window.AppAuthSessionBridge.syncProfile(user, profile));
  }

  window.AppAuth = Object.freeze({
    signUp,
    signIn,
    signOut,
    getAccountUser,
    activateAccount,
    syncLocalProfile,
    // Kept for backwards compatibility; this is the on-device finance identity, not Supabase identity.
    getCurrentUser: () => window.AppSession && window.AppSession.getCurrentUser ? window.AppSession.getCurrentUser() : null,
    validateCredentials
  });
})();
