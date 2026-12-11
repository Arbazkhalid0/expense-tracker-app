/* =========================================
   MY KHATA — USER SESSION MANAGEMENT
   ========================================= */

(function () {
  "use strict";

  let sessionActive = false;

  function startSession(user, availableKhatas) {
    const userResult = AppValidator.validateUser(user);

    if (!userResult.valid) {
      throw new Error(userResult.errors.join(" "));
    }

    if (!Array.isArray(availableKhatas)) {
      throw new Error("Invalid Khata list.");
    }

    const accessibleKhatas = availableKhatas.filter(
      function (khata) {
        const validation = AppValidator.validateKhata(
          khata
        );

        return (
          validation.valid &&
          AppPermissions.canAccessKhata(khata, user.id)
        );
      }
    );

    AppState.update(function (current) {
      current.auth.isLoggedIn = true;
      current.auth.user = AppUtils.clone(user);

      current.khata.availableKhatas =
        AppUtils.clone(accessibleKhatas);

      current.khata.activeKhata = null;
      current.khata.activeKhataId = null;

      current.finance.transactions = [];
      current.finance.accounts = [];
      current.finance.categories = [];
      current.finance.budgets = [];
      current.finance.savingsGoals = [];

      return current;
    });

    sessionActive = true;

    if (window.AppEvents) {
      AppEvents.emit("session:started", {
        userId: user.id
      });
    }

    return {
      user: AppUtils.clone(user),
      khataCount: accessibleKhatas.length
    };
  }

  function endSession() {
    const state = AppState.get();

    const userId = state.auth.user
      ? state.auth.user.id
      : null;

    sessionActive = false;

    AppState.update(function (current) {
      current.auth.isLoggedIn = false;
      current.auth.user = null;

      current.khata.activeKhata = null;
      current.khata.activeKhataId = null;
      current.khata.availableKhatas = [];

      current.finance.transactions = [];
      current.finance.accounts = [];
      current.finance.categories = [];
      current.finance.budgets = [];
      current.finance.savingsGoals = [];

      current.sync.isSyncing = false;
      current.sync.pendingChanges = 0;
      current.sync.lastSyncedAt = null;

      current.navigation.currentScreen = "home";
      current.navigation.previousScreen = null;

      return current;
    });

    if (window.AppEvents) {
      AppEvents.emit("session:ended", {
        userId: userId
      });
    }

    return true;
  }

  function isActive() {
    return (
      sessionActive &&
      AppState.get().auth.isLoggedIn === true
    );
  }

  function requireSession() {
    if (!isActive()) {
      throw new Error("An active login session is required.");
    }

    return AppUtils.clone(
      AppState.get().auth.user
    );
  }

  function getCurrentUser() {
    if (!isActive()) {
      return null;
    }

    return AppUtils.clone(
      AppState.get().auth.user
    );
  }

  window.AppSession = Object.freeze({
    start: startSession,
    end: endSession,
    isActive: isActive,
    require: requireSession,
    getCurrentUser: getCurrentUser
  });

})();
