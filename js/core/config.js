/* =========================================
   MY KHATA — CORE CONFIGURATION
   ========================================= */

(function () {
  "use strict";

  window.AppConfig = Object.freeze({

    APP_NAME: "My Khata",

    APP_VERSION: "3.1.0",

    ENVIRONMENT: "development",

    DEFAULT_CURRENCY: "PKR",

    DEFAULT_LANGUAGE: "en",

    SUPPORTED_LANGUAGES: ["en", "ur"],

    STORAGE: {
      PREFIX: "mykhata_",
      SCHEMA_VERSION: 3
    },

    AUTH: {
      ENABLED: false,
      SESSION_KEY: "mykhata_session",
      USER_KEY: "mykhata_user"
    },

    KHATA: {
      TYPES: [
        "personal",
        "family",
        "business",
        "friends"
      ],

      DEFAULT_TYPE: "personal",

      ALLOW_MULTIPLE: true,

      ALLOW_SHARED_MEMBERS: true
    },

    TRANSACTION: {
      TYPES: [
        "income",
        "expense",
        "transfer",
        "loan",
        "repayment"
      ],

      MAX_AMOUNT: 1000000000000
    },

    SYNC: {
      ENABLED: false,
      OFFLINE_FIRST: true,
      AUTO_SYNC: true
    }

  });

})();
