/* =========================================
   MY KHATA — CORE SYSTEM BOOTSTRAP
   ========================================= */

(function () {
  "use strict";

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

      window.AppCoreReady = true;

      console.info(
        "My Khata Core System initialized successfully."
      );

      window.dispatchEvent(
        new CustomEvent("mykhata:core-ready")
      );

    } catch (error) {
      window.AppCoreReady = false;

      console.error(
        "My Khata Core System Error:",
        error
      );
    }
  }

  startCoreSystem();

})();
