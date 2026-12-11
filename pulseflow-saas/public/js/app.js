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
});
