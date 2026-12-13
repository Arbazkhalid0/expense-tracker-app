/* =========================================
   MY KHATA — CORE SYSTEM BOOTSTRAP
   ========================================= */

(function () {
  "use strict";

  const LOCAL_USER_EMAIL = "local@mykhata.app";

  function ensureLocalSessionAndKhata() {
    if (!window.AppSession || !window.AppKhataContext || !window.AppKhataService) {
      return null;
    }

    if (AppSession.isActive()) {
      const ctx = AppKhataContext.getContext();
      if (!ctx.valid) {
        const khatas = AppKhataService.getMyKhatas();
        if (khatas.length > 0) {
          AppKhataContext.setActiveKhata(khatas[0].id);
        } else {
          AppKhataService.create({
            name: "My Khata",
            type: "personal",
            description: "Default personal khata",
            currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR"
          });
        }
      }
      return AppKhataContext.getContext();
    }

    const existingUsers = AppRepositories.users.findAll({
      email: LOCAL_USER_EMAIL
    });

    let user = existingUsers[0] || null;
    if (!user) {
      user = AppModels.createUser({
        name: "My Khata User",
        email: LOCAL_USER_EMAIL,
        preferredLanguage: (window.AppConfig && AppConfig.DEFAULT_LANGUAGE) || "en",
        currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR"
      });
      user = AppRepositories.users.insert(user);
    }

    const ownedKhatas = AppRepositories.khatas.findAll({
      ownerId: user.id
    }).filter(function (khata) {
      return khata.status === "active";
    });

    AppSession.start(user, ownedKhatas);

    let activeContext = null;
    if (ownedKhatas.length > 0) {
      activeContext = AppKhataContext.setActiveKhata(ownedKhatas[0].id);
    } else {
      const createdKhata = AppKhataService.create({
        name: "My Khata",
        type: "personal",
        description: "Default personal khata",
        currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR"
      });
      activeContext = AppKhataContext.setActiveKhata(createdKhata.id);
    }

    if (activeContext && activeContext.valid && window.AppAccountService) {
      const accountRepo = AppRepositories.forKhata("accounts", activeContext.khataId);
      const accounts = accountRepo.findAll({ isActive: true });
      if (accounts.length === 0) {
        AppAccountService.create({
          name: "Cash",
          type: "cash",
          openingBalance: 0,
          currency: activeContext.khata.currency || "PKR",
          description: "Default cash account"
        });
      }
    }

    return AppKhataContext.getContext();
  }

  function startCoreSystem() {
    try {
      if (!window.AppConfig) {
        throw new Error("AppConfig is not loaded.");
      }

      if (!window.AppUtils) {
        throw new Error("AppUtils is not loaded.");
      }

      if (!window.AppDatabase) {
        throw new Error("AppDatabase is not loaded.");
      }

      const requiredModules = [
        "AppEvents",
        "AppState",
        "AppValidator",
        "AppModels",
        "AppPermissions",
        "AppRepositories",
        "AppKhataContext",
        "AppSession",
        "AppKhataService",
        "AppMemberService",
        "AppAccountService",
        "AppCategoryService",
        "AppTransactionService",
        "AppTransferService",
        "AppBudgetService",
        "AppSavingsService",
        "AppLoanService",
        "AppUdhaarService"
      ];

      const missingModules = requiredModules.filter(
        function (moduleName) {
          return !window[moduleName];
        }
      );

      if (missingModules.length) {
        throw new Error(
          "Core modules are missing: " + missingModules.join(", ")
        );
      }

      const initialized = window.AppDatabase.init();

      if (initialized !== true) {
        throw new Error("Database initialization failed.");
      }

      const context = ensureLocalSessionAndKhata();
      window.AppCoreReady = true;

      if (window.AppEvents && context && context.valid) {
        AppEvents.emit("core:ready", {
          khataId: context.khataId,
          userId: context.user.id
        });
      }

      console.info(
        "My Khata Core System initialized successfully."
      );

      window.dispatchEvent(
        new CustomEvent("mykhata:core-ready", {
          detail: { context: context }
        })
      );

    } catch (error) {
      window.AppCoreReady = false;

      console.error(
        "My Khata Core System Error:",
        error
      );
    }
  }

  // Expose the local/offline bootstrap so a Supabase sign-out can return to a
  // separate guest workspace without deleting or exposing the signed-in user's records.
  window.AppBootstrap = Object.freeze({
    ensureLocalSessionAndKhata: ensureLocalSessionAndKhata
  });

  startCoreSystem();

})();
