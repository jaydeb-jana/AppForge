document.addEventListener('DOMContentLoaded', () => {
  // Avatar instant client preview
  const avatarInput = document.getElementById('avatarInput');
  const avatarPreview = document.getElementById('avatarPreview');
  if (avatarInput && avatarPreview) {
    avatarInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        avatarPreview.innerHTML = `<img src="${ev.target.result}" alt="Avatar Preview" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
      };
      reader.readAsDataURL(file);
    });
  }

  // Native Geolocation test in Settings -> Native Lab
  const btnGeo = document.getElementById('btnTestGeo');
  const geoOutput = document.getElementById('geoOutput');
  if (btnGeo && geoOutput) {
    btnGeo.addEventListener('click', () => {
      if (!navigator.geolocation) {
        geoOutput.textContent = 'Geolocation API is not supported on this device.';
        return;
      }
      geoOutput.textContent = 'Requesting GPS coordinates...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          geoOutput.textContent = `GPS Ready: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(accuracy)}m)`;
        },
        (err) => {
          geoOutput.textContent = `Location error: ${err.message}`;
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  // Web Share / Vibration test
  const btnShare = document.getElementById('btnTestShare');
  const shareOutput = document.getElementById('shareOutput');
  if (btnShare && shareOutput) {
    btnShare.addEventListener('click', async () => {
      if (navigator.vibrate) navigator.vibrate(40);
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'PulseFlow SaaS',
            text: 'Check out our PulseFlow SaaS mobile workspace!',
            url: window.location.origin
          });
          shareOutput.textContent = 'Shared via native sheet!';
        } catch (err) {
          shareOutput.textContent = 'Share dismissed or unavailable: ' + err.message;
        }
      } else {
        try {
          await navigator.clipboard.writeText(window.location.origin);
          shareOutput.textContent = 'Copied workspace URL to clipboard!';
        } catch {
          shareOutput.textContent = 'Workspace URL: ' + window.location.origin;
        }
      }
    });
  }

  // AppForge Native Push Notification Test Center
  const nativeStatusBadge = document.getElementById('nativeStatusBadge');
  const nativeUserIdText = document.getElementById('nativeUserIdText');
  const btnInstantNotif = document.getElementById('btnInstantNotif');
  const btnQueueServerNotif = document.getElementById('btnQueueServerNotif');
  const btnCheckPoll = document.getElementById('btnCheckPoll');
  const notifLogOutput = document.getElementById('notifLogOutput');

  if (nativeStatusBadge) {
    const updateBridgeBadge = () => {
      const isNative = window.AppForge && AppForge.isNativeApp();
      if (isNative) {
        nativeStatusBadge.textContent = '🟢 Native Android APK Connected';
        nativeStatusBadge.className = 'pill pill-low';
        const regId = AppForge.getRegisteredUserId();
        if (nativeUserIdText && regId) {
          nativeUserIdText.textContent = `${regId} (Registered in APK)`;
        }
      } else {
        nativeStatusBadge.textContent = '🌐 Web Browser Mode (Preview)';
        nativeStatusBadge.className = 'pill pill-medium';
      }
    };
    window.addEventListener('appforge:ready', updateBridgeBadge);
    updateBridgeBadge();
  }

  if (btnInstantNotif) {
    btnInstantNotif.addEventListener('click', async () => {
      const title = (document.getElementById('notifTitleInput')?.value || 'PulseFlow Alert').trim();
      const msg = (document.getElementById('notifMsgInput')?.value || 'Native notification test!').trim();
      const targetUrl = (document.getElementById('notifUrlInput')?.value || '/billing').trim();
      const fullUrl = targetUrl.startsWith('http') ? targetUrl : window.location.origin + (targetUrl.startsWith('/') ? targetUrl : '/' + targetUrl);

      if (window.AppForge && AppForge.isNativeApp()) {
        AppForge.sendNotification(title, msg, fullUrl);
        if (notifLogOutput) notifLogOutput.textContent = `✅ Native Android notification fired! Title: "${title}" → opens ${fullUrl}`;
      } else if ('Notification' in window) {
        const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
        if (perm === 'granted') {
          new Notification(title, { body: msg, icon: '/images/icon-192.png' });
          if (notifLogOutput) notifLogOutput.textContent = `✅ Browser Web Notification shown! (Inside APK this triggers Android system notification.)`;
        } else {
          if (notifLogOutput) notifLogOutput.textContent = `ℹ️ Browser notification permission "${perm}". Inside the APK it fires natively via AppForgeNative.`;
        }
      } else {
        if (notifLogOutput) notifLogOutput.textContent = `ℹ️ Standard browser detected. Inside your built APK this triggers Android system notification.`;
      }
    });
  }

  if (btnQueueServerNotif) {
    btnQueueServerNotif.addEventListener('click', async () => {
      const userId = nativeUserIdText?.getAttribute('data-email') || 'alex@pulseflow.io';
      const title = (document.getElementById('notifTitleInput')?.value || 'PulseFlow Alert').trim();
      const message = (document.getElementById('notifMsgInput')?.value || 'Queued from Render server').trim();
      const url = (document.getElementById('notifUrlInput')?.value || '/billing').trim();

      if (notifLogOutput) notifLogOutput.textContent = '⏳ Queueing notification on Render server...';
      try {
        const res = await fetch('/api/notifications/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, title, message, url })
        });
        const data = await res.json();
        if (data.success) {
          if (notifLogOutput) {
            notifLogOutput.textContent = `✅ Server Push Queued! ID: ${data.notification.id}. APK background service polls ${data.pollUrl} every ~60s (or re-registers now).`;
          }
          if (window.AppForge && AppForge.isNativeApp()) {
            AppForge.registerUser(userId, window.location.origin + '/api/notifications/poll');
          }
        } else {
          if (notifLogOutput) notifLogOutput.textContent = `❌ Error: ${data.error || 'Failed'}`;
        }
      } catch (err) {
        if (notifLogOutput) notifLogOutput.textContent = `❌ Request failed: ${err.message}`;
      }
    });
  }

  if (btnCheckPoll) {
    btnCheckPoll.addEventListener('click', async () => {
      const userId = nativeUserIdText?.getAttribute('data-email') || 'alex@pulseflow.io';
      try {
        const res = await fetch('/api/notifications/poll?userId=' + encodeURIComponent(userId));
        const data = await res.json();
        if (notifLogOutput) notifLogOutput.textContent = '📡 Poll JSON: ' + JSON.stringify(data);
      } catch (err) {
        if (notifLogOutput) notifLogOutput.textContent = `❌ Poll error: ${err.message}`;
      }
    });
  }
});
