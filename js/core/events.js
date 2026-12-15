
/* =========================================
   MY KHATA — EVENT MANAGEMENT
   ========================================= */

(function () {
  "use strict";

  const events = new Map();

  function on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new Error("Event callback must be a function.");
    }

    if (!events.has(eventName)) {
      events.set(eventName, new Set());
    }

    events.get(eventName).add(callback);

    return function unsubscribe() {
      off(eventName, callback);
    };
  }

  function off(eventName, callback) {
    const listeners = events.get(eventName);

    if (!listeners) return;

    listeners.delete(callback);

    if (listeners.size === 0) {
      events.delete(eventName);
    }
  }

  function emit(eventName, data = null) {
    const listeners = events.get(eventName);

    if (listeners) listeners.forEach(function (callback) {
      try {
        callback(data);
      } catch (error) {
        console.error(
          "Event error:",
          eventName,
          error
        );
      }
    });

    // Activity logging is intentionally separate from financial records.
    if (window.AppActivityLog && /^(transaction:|loan:|savings:|udhaar:|category:)/.test(String(eventName))) {
      try { window.AppActivityLog.record(eventName, data || {}); }
      catch (error) { console.warn("Activity log could not be saved", error); }
    }
  }

  function once(eventName, callback) {
    let unsubscribe;

    unsubscribe = on(eventName, function (data) {
      unsubscribe();
      callback(data);
    });

    return unsubscribe;
  }

  function clear(eventName) {
    if (eventName) {
      events.delete(eventName);
    } else {
      events.clear();
    }
  }

  window.AppEvents = Object.freeze({
    on,
    off,
    emit,
    once,
    clear
  });

})();
