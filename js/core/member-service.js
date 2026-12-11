/* =========================================
   MY KHATA — MEMBER MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  const ALLOWED_PERMISSIONS = [
    "canView",
    "canAddTransactions",
    "canEditTransactions",
    "canDeleteTransactions",
    "canInviteMembers",
    "canManageSettings"
  ];

  function getCurrentUser() {
    return AppSession.require();
  }

  function getKhata(khataId) {
    const khata = AppRepositories.khatas.findById(
      khataId
    );

    if (!khata || khata.status !== "active") {
      throw new Error("Active Khata not found.");
    }

    return khata;
  }

  function requireOwner(khata, user) {
    if (!AppPermissions.isOwner(khata, user.id)) {
      throw new Error("Only the Khata owner can perform this action.");
    }
  }

  function refreshKhata(khata) {
    const updated = AppRepositories.khatas.update(
      khata.id,
      {
        members: AppUtils.clone(khata.members)
      }
    );

    if (!updated) {
      throw new Error("Unable to update Khata members.");
    }

    const state = AppState.get();

    const updatedList = state.khata.availableKhatas.map(
      function (item) {
        return item.id === updated.id ? updated : item;
      }
    );

    AppState.set(
      "khata.availableKhatas",
      updatedList
    );

    if (state.khata.activeKhataId === updated.id) {
      AppState.set(
        "khata.activeKhata",
        AppUtils.clone(updated)
      );
    }

    return updated;
  }

  function validatePermissions(permissions) {
    if (!AppUtils.isObject(permissions)) {
      throw new Error("Invalid permissions.");
    }

    Object.keys(permissions).forEach(function (key) {
      if (!ALLOWED_PERMISSIONS.includes(key)) {
        throw new Error("Unknown permission: " + key);
      }

      if (typeof permissions[key] !== "boolean") {
        throw new Error("Permission values must be true or false.");
      }
    });

    if (permissions.canView === false) {
      throw new Error(
        "A member must have viewing permission to access a Khata."
      );
    }

    return true;
  }

  function addMember(khataId, targetUserId, permissions) {
    const currentUser = getCurrentUser();
    const khata = getKhata(khataId);

    requireOwner(khata, currentUser);

    if (!AppUtils.isNonEmptyString(targetUserId)) {
      throw new Error("Valid user ID is required.");
    }

    if (targetUserId === khata.ownerId) {
      throw new Error("The owner is already a member.");
    }

    const existing = khata.members.find(function (member) {
      return (
        member.userId === targetUserId &&
        member.status === "active"
      );
    });

    if (existing) {
      throw new Error("This user is already a member.");
    }

    permissions = permissions || {
      canView: true,
      canAddTransactions: false,
      canEditTransactions: false,
      canDeleteTransactions: false,
      canInviteMembers: false,
      canManageSettings: false
    };

    validatePermissions(permissions);

    const member = AppModels.createMember(
      khata.id,
      targetUserId,
      "member",
      permissions
    );

    AppRepositories.members.insert(member);

    try {
      khata.members.push(member);

      const updatedKhata = refreshKhata(khata);

      AppEvents.emit("member:added", {
        khataId: khata.id,
        userId: targetUserId
      });

      return member;

    } catch (error) {
      AppRepositories.members.remove(member.id);
      throw error;
    }
  }

  function getMembers(khataId) {
    const currentUser = getCurrentUser();
    const khata = getKhata(khataId);

    if (!AppPermissions.canAccessKhata(khata, currentUser.id)) {
      throw new Error("You cannot view this Khata.");
    }

    return AppUtils.clone(
      khata.members || []
    );
  }

  function updatePermissions(
    khataId,
    memberId,
    permissions
  ) {
    const currentUser = getCurrentUser();
    const khata = getKhata(khataId);

    requireOwner(khata, currentUser);
    validatePermissions(permissions);

    const member = khata.members.find(function (item) {
      return (
        item.id === memberId &&
        item.role !== "owner" &&
        item.status === "active"
      );
    });

    if (!member) {
      throw new Error("Active member not found.");
    }

    const updatedPermissions = Object.assign(
      {},
      member.permissions,
      permissions
    );

    validatePermissions(updatedPermissions);

    const updatedMember = Object.assign(
      {},
      member,
      {
        permissions: updatedPermissions
      }
    );

    AppRepositories.members.update(
      memberId,
      {
        permissions: updatedPermissions
      }
    );

    khata.members = khata.members.map(function (item) {
      return item.id === memberId
        ? updatedMember
        : item;
    });

    refreshKhata(khata);

    AppEvents.emit("member:permissions-updated", {
      khataId: khataId,
      memberId: memberId
    });

    return updatedMember;
  }

  function removeMember(khataId, memberId) {
    const currentUser = getCurrentUser();
    const khata = getKhata(khataId);

    requireOwner(khata, currentUser);

    const member = khata.members.find(function (item) {
      return (
        item.id === memberId &&
        item.role !== "owner" &&
        item.status === "active"
      );
    });

    if (!member) {
      throw new Error("Active member not found.");
    }

    AppRepositories.members.update(
      memberId,
      {
        status: "removed",
        removedAt: new Date().toISOString()
      }
    );

    khata.members = khata.members.map(function (item) {
      return item.id === memberId
        ? Object.assign({}, item, {
            status: "removed",
            removedAt: new Date().toISOString()
          })
        : item;
    });

    refreshKhata(khata);

    AppEvents.emit("member:removed", {
      khataId: khataId,
      memberId: memberId
    });

    return true;
  }

  window.AppMemberService = Object.freeze({
    add: addMember,
    getAll: getMembers,
    updatePermissions: updatePermissions,
    remove: removeMember
  });

})();
