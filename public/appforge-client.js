/**
 * AppForge Native Bridge & Push Notification Client
 * Include this script in your website or web application.
 */
(function(window) {
  'use strict';

  const AppForge = {
    /**
     * Check if the website is running inside the downloaded AppForge Android App.
     * @returns {boolean}
     */
    isNativeApp: function() {
      return typeof window.AppForgeNative !== 'undefined' && 
             typeof window.AppForgeNative.isNativeApp === 'function' &&
             window.AppForgeNative.isNativeApp();
    },

    /**
     * Call this when a user logs in to their account on your website.
     * If inside the Android App, it will link this account to this phone and start the notification poller.
     * If inside a standard browser, it safely does nothing.
     * 
     * @param {string} userId - Unique identifier of the logged-in user (e.g., "user_102" or email)
     * @param {string} [notificationEndpoint] - (Optional) Server URL that returns new notifications for this user.
     *                                          Example: "https://yourdomain.com/api/notifications/poll"
     */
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

    /**
     * Call this when the user logs out from your website.
     */
    logoutUser: function() {
      if (this.isNativeApp()) {
        console.log('[AppForge] Logging out user from native notifications.');
        window.AppForgeNative.logoutUser();
      }
    },

    /**
     * Trigger an instant native system notification on the device.
     * 
     * @param {string} title - Notification title
     * @param {string} message - Notification body text
     * @param {string} [clickUrl] - (Optional) URL to open in app when clicked
     */
    sendNotification: function(title, message, clickUrl) {
      if (this.isNativeApp()) {
        window.AppForgeNative.postNotification(title, message, clickUrl || window.location.href);
        return true;
      } else {
        console.warn('[AppForge] Not in native app. Cannot trigger native notification.');
        return false;
      }
    },

    /**
     * Get the currently registered user ID inside the Android App.
     * @returns {string}
     */
    getRegisteredUserId: function() {
      if (this.isNativeApp()) {
        return window.AppForgeNative.getUserId() || '';
      }
      return '';
    }
  };

  // Expose globally
  window.AppForge = AppForge;

  // Auto-dispatch an event once AppForge is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      window.dispatchEvent(new CustomEvent('appforge:ready', { detail: { isNative: AppForge.isNativeApp() } }));
    });
  } else {
    window.dispatchEvent(new CustomEvent('appforge:ready', { detail: { isNative: AppForge.isNativeApp() } }));
  }

})(window);
