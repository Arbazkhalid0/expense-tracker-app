/* =========================================
   MY KHATA — KHATA MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  function requireUser() {
    return AppSession.require();
  }

  function create(data) {
    const user = requireUser();

    data = data || {};

    const khata = AppModels.createKhata(
      data,
      user.id
    );

    const validation = AppValidator.validateKhata(
      khata
    );

    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }

    const savedKhata = AppRepositories.khatas.insert(
      khata
    );

    const member = AppModels.createMember(
      savedKhata.id,
      user.id,
      "owner",
      {
        canView: true,
        canAddTransactions: true,
        canEditTransactions: true,
        canDeleteTransactions: true,
        canInviteMembers: true,
        canManageSettings: true
      }
    );

    let memberSaved = false;

    try {
      AppRepositories.members.insert(member);
      memberSaved = true;

      const updatedKhata = AppRepositories.khatas.update(
        savedKhata.id,
        {
          members: [member]
        }
      );

      if (!updatedKhata) {
        throw new Error("Unable to initialize Khata owner.");
      }

      const state = AppState.get();

      const khatas = state.khata.availableKhatas.filter(
        function (item) {
          return item.id !== savedKhata.id;
        }
      );

      khatas.push(updatedKhata);

      AppState.set("khata.availableKhatas", khatas);

      if (!AppKhataContext.getActiveKhata()) {
        AppKhataContext.setActiveKhata(
          updatedKhata.id
        );
      }

      AppEvents.emit("khata:created", {
        khataId: updatedKhata.id,
        name: updatedKhata.name
      });

      return updatedKhata;

    } catch (error) {
      if (memberSaved) {
        AppRepositories.members.remove(member.id);
      }
      AppRepositories.khatas.remove(savedKhata.id);
      throw error;
    }
  }

  function getMyKhatas() {
    const user = requireUser();

    const ownedKhatas = AppRepositories.khatas.findAll({
      ownerId: user.id
    });

    const memberships = AppRepositories.members.findAll({
      userId: user.id,
      status: "active"
    });

    const memberKhatas = memberships.map(function (member) {
      return AppRepositories.khatas.findById(
        member.khataId
      );
    }).filter(Boolean);

    const combined = new Map();

    ownedKhatas.concat(memberKhatas).forEach(
      function (khata) {
        if (
          khata.status === "active" &&
          AppPermissions.canAccessKhata(
            khata,
            user.id
          )
        ) {
          combined.set(khata.id, khata);
        }
      }
    );

    return Array.from(combined.values());
  }

  function switchKhata(khataId) {
    requireUser();

    const khata = AppRepositories.khatas.findById(
      khataId
    );

    if (!khata) {
      throw new Error("Khata not found.");
    }

    const user = AppSession.getCurrentUser();

    if (!AppPermissions.canAccessKhata(khata, user.id)) {
      throw new Error("You do not have access to this Khata.");
    }

    const availableKhatas = getMyKhatas();

    AppState.set(
      "khata.availableKhatas",
      availableKhatas
    );

    return AppKhataContext.setActiveKhata(khataId);
  }

  function rename(khataId, newName) {
    requireUser();

    if (!AppUtils.isNonEmptyString(newName)) {
      throw new Error("Khata name is required.");
    }

    const khata = AppRepositories.khatas.findById(
      khataId
    );

    if (!khata) {
      throw new Error("Khata not found.");
    }

    const user = AppSession.getCurrentUser();

    if (
      !AppPermissions.canManageKhataSettings(
        khata,
        user.id
      )
    ) {
      throw new Error("You cannot rename this Khata.");
    }

    const updated = AppRepositories.khatas.update(
      khataId,
      {
        name: newName.trim()
      }
    );

    refreshKhataInState(updated);

    AppEvents.emit("khata:updated", {
      khataId: khataId
    });

    return updated;
  }

  function refreshKhataInState(khata) {
    const state = AppState.get();

    const updatedList = state.khata.availableKhatas.map(
      function (item) {
        return item.id === khata.id ? khata : item;
      }
    );

    AppState.set(
      "khata.availableKhatas",
      updatedList
    );

    if (
      state.khata.activeKhataId === khata.id
    ) {
      AppState.set(
        "khata.activeKhata",
        AppUtils.clone(khata)
      );
    }
  }

  function closeKhata(khataId) {
    requireUser();

    const khata = AppRepositories.khatas.findById(
      khataId
    );

    if (!khata) {
      throw new Error("Khata not found.");
    }

    const user = AppSession.getCurrentUser();

    if (!AppPermissions.canCloseKhata(khata, user.id)) {
      throw new Error("Only the owner can close this Khata.");
    }

    const updated = AppRepositories.khatas.update(
      khataId,
      {
        status: "closed"
      }
    );

    if (
      AppKhataContext.getActiveKhataId() === khataId
    ) {
      AppKhataContext.clearActiveKhata();
    }

    AppState.set(
      "khata.availableKhatas",
      getMyKhatas()
    );

    AppEvents.emit("khata:closed", {
      khataId: khataId
    });

    return updated;
  }

  window.AppKhataService = Object.freeze({
    create,
    getMyKhatas,
    switchKhata,
    rename,
    close: closeKhata
  });

})();
