# AppForge (NativeAPK Studio)

Professional Web-to-Native Android APK Builder and Studio. Convert any responsive website or web app into a high-performance native Android application with splash screens, offline support, pull-to-refresh, status bar theming, and real-time APK generation.

---

## 🚀 Features

- **Instant Web-to-APK**: Package any URL into a standalone Android APK.
- **Custom Splash Screen**: Brand colors, customizable splash duration, and animations (zoom, fade, bounce, pulse, slide).
- **Offline Fallback**: Built-in offline detector with retry button when no internet is available.
- **Android Native Polish**: Swipe-to-refresh, custom status bar colors, custom user-agent, and hardware back button navigation.
- **Live Build Progress**: Real-time compilation and packaging status streamed to the web dashboard.
- **Auto-signing**: Pre-configured with automatic zipalign and apksigner for production-ready packages.

---

## 📋 Prerequisites

To run and build APKs on any machine, ensure the following are installed:

1. **Node.js** (v18 or higher recommended)
2. **Java Development Kit (JDK 17+)**
   - Ensure `JAVA_HOME` is set or `java`/`javac` is in your system `PATH`.
3. **Android SDK**
   - Android Build Tools (e.g., version 35.0.0 or latest) with `aapt2`, `zipalign`, `d8`, and `apksigner`.
   - Android Platforms (e.g., `android-36` or latest `android.jar`).
   - If installed via Android Studio, it is auto-detected at `%LOCALAPPDATA%\Android\Sdk` on Windows.

---

## 🛠️ Setup & Running

1. **Clone the repository:**
   ```bash
   git clone https://github.com/jaydeb-jana/AppForge.git
   cd AppForge
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment (Optional):**
   If your Java or Android SDK is installed in a custom location, copy `.env.example` to `.env` and set your paths:
   ```bash
   cp .env.example .env
   ```

4. **Start the studio:**
   - On Windows: Run `start.bat` or:
     ```bash
     npm start
     ```
   - Open your browser at: [http://localhost:3050](http://localhost:3050)

---

## 🔔 Native Push Notifications & Web Bridge

AppForge includes a native bidirectional JavaScript bridge and a background polling notification service that allows your server to push notifications directly to users' phones **without any third-party services (like OneSignal or Firebase)**.

### 1. In your Website / Web Application:
Include `appforge-client.js` or call the bridge directly when a user logs in:

```html
<script src="appforge-client.js"></script>
<script>
  // Runs whenever your user logs in on the site
  function onUserLoggedIn(userId) {
    if (window.AppForge && AppForge.isNativeApp()) {
      // User is inside the downloaded Native Android App!
      // Register user and set your server's polling endpoint:
      AppForge.registerUser(userId, 'https://yourwebsite.com/api/notifications/poll');
      console.log('AppForge Native Android App detected! Notifications active.');
    } else {
      // User is in a standard desktop/mobile browser:
      console.log('Standard web browser detected. No native notifications.');
    }
  }

  // Trigger an instant native system notification from JavaScript:
  // AppForge.sendNotification("Order Shipped!", "Your order #104 has been dispatched.", "https://yourwebsite.com/orders/104");
</script>
```

### 2. On your Server:
When your server wants to push a notification to a user's phone, return a JSON response from your polling endpoint:

```json
{
  "hasNotification": true,
  "id": "notif_987654",
  "title": "New Message from Admin",
  "message": "You received a new message in your inbox.",
  "url": "https://yourwebsite.com/inbox"
}
```

The Android app will automatically display a high-priority system notification with the app icon, sound, and vibration. Tapping the notification immediately opens the app to the specified target URL.

---

## 📁 Project Structure

```
├── builder/             # APK build pipeline & compilation engine
│   ├── apkEngine.js     # Resource compiler, DEX compiler, packager & signer
│   ├── generateDefaultIcons.js
│   └── testBuild.js     # Verification script for local build tools
├── public/              # Frontend web UI & build dashboard
├── template/            # Native Android project template & Java sources
├── tools/               # Keystore & build utilities
├── server.js            # Express API server & build coordinator
├── start.bat            # Windows quick-launch script
└── package.json         # Node.js dependencies
```

---

## 📄 License
ISC
