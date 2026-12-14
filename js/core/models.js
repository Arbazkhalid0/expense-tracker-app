/* =========================================
   MY KHATA — DATA MODELS
   ========================================= */

(function () {
  "use strict";

  function baseRecord(khataId, createdBy) {
    const now = new Date().toISOString();

    return {
      id: AppUtils.generateId(),
      khataId: khataId || null,
      createdBy: createdBy || null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "local"
    };
  }

  function createUser(data) {
    data = data || {};

    return {
      id: AppUtils.generateId("user"),
      name: data.name || "",
      email: data.email || "",
      emailVerified: false,
      photoURL: null,
      preferredLanguage: "en",
      currency: "PKR",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: "active"
    };
  }

  function createKhata(data, ownerId) {
    data = data || {};

    return {
      id: AppUtils.generateId("khata"),
      name: data.name || "",
      type: data.type || "personal",
      ownerId: ownerId || null,
      description: data.description || "",
      currency: data.currency || "PKR",
      members: [],
      settings: {
        allowMemberInvites: false,
        requireApproval: true
      },
      status: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function createMember(khataId, userId, role, permissions) {
    return {
      id: AppUtils.generateId("member"),
      khataId: khataId,
      userId: userId,
      role: role || "member",
      permissions: Object.assign({
        canView: true,
        canAddTransactions: false,
        canEditTransactions: false,
        canDeleteTransactions: false,
        canInviteMembers: false,
        canManageSettings: false
      }, permissions || {}),
      status: "active",
      joinedAt: new Date().toISOString()
    };
  }

  function createTransaction(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      type: data.type || "expense",
      amountMinor: data.amountMinor || 0,
      currency: data.currency || "PKR",
      categoryId: data.categoryId || null,
      accountId: data.accountId || null,
      destinationAccountId:
        data.destinationAccountId || null,
      date: data.date || AppUtils.getToday(),
      title: data.title || "",
      description: data.description || "",
      notes: data.notes || "",
      relatedRecordId: data.relatedRecordId || null,
      metadata: AppUtils.isObject(data.metadata) ? AppUtils.clone(data.metadata) : {},
      version: 1
    });
  }

  function createAccount(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      name: data.name || "",
      type: data.type || "cash",
      currency: data.currency || "PKR",
      openingBalanceMinor:
        data.openingBalanceMinor || 0,
      isActive: true,
      description: data.description || ""
    });
  }

  function createCategory(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      name: data.name || "",
      type: data.type || "expense",
      icon: data.icon || "",
      color: data.color || "",
      isDefault: false,
      isActive: true
    });
  }

  function createBudget(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      name: data.name || "",
      categoryId: data.categoryId || null,
      amountMinor: data.amountMinor || 0,
      period: data.period || "monthly",
      startDate: data.startDate || AppUtils.getToday(),
      endDate: data.endDate || null,
      alertAtPercent: 80,
      isActive: true
    });
  }

  function createSavingsGoal(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      name: data.name || "",
      targetAmountMinor: data.targetAmountMinor || 0,
      savedAmountMinor: 0,
      targetDate: data.targetDate || null,
      status: "active",
      description: data.description || ""
    });
  }

  function createLoan(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      direction: data.direction || "borrowed",
      personName: data.personName || "",
      phone: data.phone || "",
      amountMinor: data.amountMinor || 0,
      settledAmountMinor: 0,
      currency: data.currency || "PKR",
      startDate: data.startDate || AppUtils.getToday(),
      dueDate: data.dueDate || null,
      status: "active",
      description: data.description || ""
    });
  }

  function createUdhaarAccount(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      name: data.name || "",
      type: data.type || "shop",
      phone: data.phone || "",
      address: data.address || "",
      openingBalanceMinor: data.openingBalanceMinor || 0,
      isActive: true
    });
  }

  function createUdhaarEntry(data) {
    data = data || {};

    const record = baseRecord(
      data.khataId,
      data.createdBy
    );

    return Object.assign(record, {
      udhaarAccountId: data.udhaarAccountId || null,
      type: data.type || "purchase",
      amountMinor: data.amountMinor || 0,
      date: data.date || AppUtils.getToday(),
      title: data.title || "",
      description: data.description || "",
      paymentAccountId: data.paymentAccountId || null,
      relatedEntryId: data.relatedEntryId || null
    });
  }

  window.AppModels = Object.freeze({
    createUser,
    createKhata,
    createMember,
    createTransaction,
    createAccount,
    createCategory,
    createBudget,
    createSavingsGoal,
    createLoan,
    createUdhaarAccount,
    createUdhaarEntry
  });

})();
