/* =========================================
   MY KHATA — PERMISSIONS SYSTEM
   ========================================= */

(function () {
  "use strict";

  const DEFAULT_PERMISSIONS = Object.freeze({
    canView: true,
    canAddTransactions: false,
    canEditTransactions: false,
    canDeleteTransactions: false,
    canInviteMembers: false,
    canManageSettings: false
  });

  // Check whether the user owns this Khata
  function isOwner(khata, userId) {
    if (!khata || !userId) {
      return false;
    }

    return khata.ownerId === userId;
  }

  // Find the user's active membership
  function getMembership(khata, userId) {
    if (!khata || !userId) {
      return null;
    }

    const members = Array.isArray(khata.members)
      ? khata.members
      : [];

    return members.find(function (member) {
      return (
        member &&
        member.userId === userId &&
        member.status === "active" &&
        (!member.khataId ||
          member.khataId === khata.id)
      );
    }) || null;
  }

  // Check whether the user can access a Khata
  function canAccessKhata(khata, userId) {
    if (!khata || !userId) {
      return false;
    }

    if (khata.status !== "active") {
      return false;
    }

    if (isOwner(khata, userId)) {
      return true;
    }

    const membership = getMembership(
      khata,
      userId
    );

    return Boolean(
      membership &&
      membership.permissions &&
      membership.permissions.canView === true
    );
  }

  // Check a specific permission
  function can(khata, userId, permission) {
    if (!khata || !userId || !permission) {
      return false;
    }

    if (khata.status !== "active") {
      return false;
    }

    // The owner has full access
    if (isOwner(khata, userId)) {
      return true;
    }

    const membership = getMembership(
      khata,
      userId
    );

    if (!membership) {
      return false;
    }

    if (
      !membership.permissions ||
      membership.permissions.canView !== true
    ) {
      return false;
    }

    if (
      !Object.prototype.hasOwnProperty.call(
        DEFAULT_PERMISSIONS,
        permission
      )
    ) {
      return false;
    }

    return (
      membership.permissions[permission] === true
    );
  }

  // Get the effective permissions of a user
  function getPermissions(khata, userId) {
    if (!canAccessKhata(khata, userId)) {
      return Object.assign({}, DEFAULT_PERMISSIONS, {
        canView: false
      });
    }

    if (isOwner(khata, userId)) {
      return {
        canView: true,
        canAddTransactions: true,
        canEditTransactions: true,
        canDeleteTransactions: true,
        canInviteMembers: true,
        canManageSettings: true
      };
    }

    const membership = getMembership(
      khata,
      userId
    );

    return Object.assign(
      {},
      DEFAULT_PERMISSIONS,
      membership.permissions || {}
    );
  }

  // Check whether a user can manage Khata members
  function canManageMembers(khata, userId) {
    return (
      isOwner(khata, userId) ||
      can(khata, userId, "canInviteMembers")
    );
  }

  // Only the owner can close or delete a Khata
  function canCloseKhata(khata, userId) {
    return isOwner(khata, userId);
  }

  // Check whether a user can change Khata settings
  function canManageKhataSettings(khata, userId) {
    return (
      isOwner(khata, userId) ||
      can(khata, userId, "canManageSettings")
    );
  }

  window.AppPermissions = Object.freeze({
    isOwner,
    getMembership,
    canAccessKhata,
    can,
    getPermissions,
    canManageMembers,
    canCloseKhata,
    canManageKhataSettings
  });

})();
