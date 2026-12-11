/* =========================================
   MY KHATA — CENTRAL STATE MANAGEMENT
   Android Compatible Version
   ========================================= */

(function () {
  "use strict";

  const initialState = {
    auth: {
      isLoggedIn: false,
      user: null
    },

    khata: {
      activeKhataId: null,
      activeKhata: null,
      availableKhatas: []
    },

    navigation: {
      currentScreen: "home",
      previousScreen: null
    },

    finance: {
      transactions: [],
      accounts: [],
      categories: [],
      budgets: [],
      savingsGoals: []
    },

    sync: {
      isOnline: true,
      isSyncing: false,
      pendingChanges: 0,
      lastSyncedAt: null
    },

    settings: {
      language: "en",
      currency: "PKR"
    }
  };

  function cloneData(value) {
    if (typeof structuredClone === "function") {
      return structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
  }

  let state = cloneData(initialState);

  const listeners = new Set();

  function getState() {
    return cloneData(state);
  }

  function updateState(updater) {
    if (typeof updater !== "function") {
      throw new Error("State updater must be a function.");
    }

    const nextState = updater(getState());

    if (!nextState || typeof nextState !== "object") {
      throw new Error("Invalid state update.");
    }

    state = cloneData(nextState);

    notifyListeners();

    return getState();
  }

  function setState(path, value) {
    if (typeof path !== "string" || !path.trim()) {
      throw new Error("Invalid state path.");
    }

    const keys = path.split(".");

    updateState(function (current) {
      let target = current;

      for (let i = 0; i < keys.length - 1; i++) {
        if (
          !target[keys[i]] ||
          typeof target[keys[i]] !== "object"
        ) {
          target[keys[i]] = {};
        }

        target = target[keys[i]];
      }

      target[keys[keys.length - 1]] = value;

      return current;
    });
  }

  function subscribe(callback) {
    if (typeof callback !== "function") {
      throw new Error("Listener must be a function.");
    }

    listeners.add(callback);

    return function unsubscribe() {
      listeners.delete(callback);
    };
  }

  function notifyListeners() {
    const currentState = getState();

    listeners.forEach(function (callback) {
      try {
        callback(currentState);
      } catch (error) {
        console.error("State listener error:", error);
      }
    });
  }

  function resetState() {
    state = cloneData(initialState);
    notifyListeners();
  }

  window.AppState = Object.freeze({
    get: getState,
    update: updateState,
    set: setState,
    subscribe: subscribe,
    reset: resetState
  });

})();
