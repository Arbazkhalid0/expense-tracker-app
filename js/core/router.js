
/* =========================================
   MY KHATA — NAVIGATION ROUTER
   ========================================= */

(function () {
  "use strict";

  const routes = {
    home: {
      title: "My Khata",
      element: "screen-home"
    },

    history: {
      title: "History",
      element: "screen-history"
    },

    analytics: {
      title: "Analytics",
      element: "screen-analytics"
    },

    settings: {
      title: "Settings",
      element: "screen-settings"
    }
  };

  let currentScreen = "home";
  let initialized = false;

  function register(name, title, elementId) {
    if (!name || !title || !elementId) {
      throw new Error("Invalid route details.");
    }

    routes[name] = {
      title: title,
      element: elementId
    };
  }

  function navigate(screenName) {
    const route = routes[screenName];

    if (!route) {
      console.warn("Route not found:", screenName);
      return false;
    }

    const target = document.getElementById(
      route.element
    );

    if (!target) {
      console.warn(
        "Screen element not found:",
        route.element
      );
      return false;
    }

    document.querySelectorAll(".screen").forEach(
      function (screen) {
        screen.classList.remove("active");
      }
    );

    target.classList.add("active");

    document.querySelectorAll(".nav-item").forEach(
      function (button) {
        button.classList.toggle(
          "active",
          button.dataset.screen === screenName
        );
      }
    );

    const titleElement = document.getElementById(
      "screenTitle"
    );

    if (titleElement) {
      titleElement.textContent = route.title;
    }

    const previousScreen = currentScreen;
    currentScreen = screenName;

    if (window.AppState) {
      window.AppState.set(
        "navigation.currentScreen",
        screenName
      );

      window.AppState.set(
        "navigation.previousScreen",
        previousScreen
      );
    }

    if (window.AppEvents) {
      window.AppEvents.emit("navigation:changed", {
        current: screenName,
        previous: previousScreen
      });
    }

    return true;
  }

  function init() {
    if (initialized) return;

    document.addEventListener("click", function (event) {
      const button = event.target.closest(
        "[data-screen]"
      );

      if (!button) return;

      const screenName = button.dataset.screen;

      if (routes[screenName]) {
        event.preventDefault();
        navigate(screenName);
      }
    });

    initialized = true;
  }

  function getCurrentScreen() {
    return currentScreen;
  }

  function getRoutes() {
    return Object.keys(routes);
  }

  window.AppRouter = Object.freeze({
    init: init,
    navigate: navigate,
    register: register,
    current: getCurrentScreen,
    getRoutes: getRoutes
  });

})();
