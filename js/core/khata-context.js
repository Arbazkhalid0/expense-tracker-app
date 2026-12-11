/* =========================================
   MY KHATA — ACTIVE KHATA CONTEXT
   ========================================= */

(function () {
  "use strict";

  function getCurrentUser() {
    const state = AppState.get();

    return state.auth.user || null;
  }

  function getActiveKhata() {
    const state = AppState.get();

    return state.khata.activeKhata || null;
  }

  function getActiveKhataId() {
    const khata = getActiveKhata();

    return khata ? khata.id : null;
  }

  function getContext() {
    const user = getCurrentUser();
    const khata = getActiveKhata();

    if (!user) {
      return {
        authenticated: false,
        valid: false,
        user: null,
        khata: null,
        khataId: null,
        role: null,
        permissions: null
      };
    }

    if (!khata) {
      return {
        authenticated: true,
        valid: false,
        user: user,
        khata: null,
        khataId: null,
        role: null,
        permissions: null
      };
    }

    const hasAccess = AppPermissions.canAccessKhata(
      khata,
      user.id
    );

    if (!hasAccess) {
      return {
        authenticated: true,
        valid: false,
        user: user,
        khata: null,
        khataId: null,
        role: null,
        permissions: null
      };
    }

    const owner = AppPermissions.isOwner(
      khata,
      user.id
    );

    const membership = AppPermissions.getMembership(
      khata,
      user.id
    );

    return {
      authenticated: true,
      valid: true,
      user: user,
      khata: khata,
      khataId: khata.id,
      role: owner ? "owner" : membership.role,
      permissions: AppPermissions.getPermissions(
        khata,
        user.id
      )
    };
  }

  function requireContext() {
    const context = getContext();

    if (!context.authenticated) {
      throw new Error("Please log in first.");
    }

    if (!context.valid) {
      throw new Error(
        "Please select a Khata you have access to."
      );
    }

    return context;
  }

  function requirePermission(permission) {
    const context = requireContext();

    if (
      !context.permissions ||
      context.permissions[permission] !== true
    ) {
      throw new Error(
        "You do not have permission to perform this action."
      );
    }

    return context;
  }

  function setActiveKhata(khataId) {
    if (!AppUtils.isNonEmptyString(khataId)) {
      throw new Error("Valid Khata ID is required.");
    }

    const state = AppState.get();
    const user = state.auth.user;

    if (!user) {
      throw new Error("Please log in first.");
    }

    const khata = state.khata.availableKhatas.find(
      function (item) {
        return item.id === khataId;
      }
    );

    if (!khata) {
      throw new Error(
        "Khata is not available in this account."
      );
    }

    if (!AppPermissions.canAccessKhata(khata, user.id)) {
      throw new Error("Access to this Khata is denied.");
    }

    AppState.update(function (current) {
      current.khata.activeKhataId = khata.id;
      current.khata.activeKhata = AppUtils.clone(khata);

      return current;
    });

    if (window.AppEvents) {
      AppEvents.emit("khata:changed", {
        khataId: khata.id,
        khataName: khata.name
      });
    }

    return getContext();
  }

  function clearActiveKhata() {
    AppState.update(function (current) {
      current.khata.activeKhataId = null;
      current.khata.activeKhata = null;

      return current;
    });

    if (window.AppEvents) {
      AppEvents.emit("khata:cleared");
    }
  }

  window.AppKhataContext = Object.freeze({
    getCurrentUser,
    getActiveKhata,
    getActiveKhataId,
    getContext,
    requireContext,
    requirePermission,
    setActiveKhata,
    clearActiveKhata
  });

})();
