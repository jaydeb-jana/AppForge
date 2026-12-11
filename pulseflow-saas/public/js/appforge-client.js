/**
 * AppForge Native Bridge & Push Notification Client
 * Include this script in your website or web application.
 */
(function(window) {
  'use strict';

  const AppForge = {
    isNativeApp: function() {
      return typeof window.AppForgeNative !== 'undefined' &&
             typeof window.AppForgeNative.isNativeApp === 'function' &&
             window.AppForgeNative.isNativeApp();
    },

    registerUser: function(userId, notificationEndpoint) {
      if (this.isNativeApp()) {
        console.log('[AppForge] Native app detected. Registering user:', userId);
        if (notificationEndpoint) {
          window.AppForgeNative.registerUser(userId, notificationEndpoint);
        } else {
          window.AppForgeNative.registerUser(userId);
        }
        return true;
      } else {
        console.log('[AppForge] Standard web browser. Skipping native notification registration.');
        return false;
      }
    },

    logoutUser: function() {
      if (this.isNativeApp()) {
        console.log('[AppForge] Logging out user from native notifications.');
        window.AppForgeNative.logoutUser();
      }
    },

    sendNotification: function(title, message, clickUrl) {
      if (this.isNativeApp()) {
        window.AppForgeNative.postNotification(title, message, clickUrl || window.location.href);
        return true;
      } else {
        console.warn('[AppForge] Not in native app. Cannot trigger native notification.');
        return false;
      }
    },

    getRegisteredUserId: function() {
      if (this.isNativeApp()) {
        return window.AppForgeNative.getUserId() || '';
      }
      return '';
    }
  };

  window.AppForge = AppForge;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      window.dispatchEvent(new CustomEvent('appforge:ready', { detail: { isNative: AppForge.isNativeApp() } }));
    });
  } else {
    window.dispatchEvent(new CustomEvent('appforge:ready', { detail: { isNative: AppForge.isNativeApp() } }));
  }
})(window);
