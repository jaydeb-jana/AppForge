const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const archiver = require('archiver');
const qrcode = require('qrcode');
const crypto = require('crypto');

// Dynamic path resolution with fallback to environment variables & local tools
const LOCAL_JDK = path.join(__dirname, '..', 'tools', 'jdk', 'jdk-17.0.21.1+2');
const JAVA_HOME_PATH = process.env.JAVA_HOME || (fs.existsSync(LOCAL_JDK) ? LOCAL_JDK : '');
const JDK_BIN = JAVA_HOME_PATH ? path.join(JAVA_HOME_PATH, 'bin') : '';

const ANDROID_SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : '');

function getBuildToolsDir() {
  if (process.env.ANDROID_BUILD_TOOLS && fs.existsSync(process.env.ANDROID_BUILD_TOOLS)) {
    return process.env.ANDROID_BUILD_TOOLS;
  }
  const defaultPath = path.join(ANDROID_SDK, 'build-tools', '35.0.0');
  if (fs.existsSync(defaultPath)) return defaultPath;
  const buildToolsBase = path.join(ANDROID_SDK, 'build-tools');
  if (fs.existsSync(buildToolsBase)) {
    const versions = fs.readdirSync(buildToolsBase).sort().reverse();
    if (versions.length > 0) return path.join(buildToolsBase, versions[0]);
  }
  return defaultPath;
}

function getAndroidJar() {
  if (process.env.ANDROID_JAR && fs.existsSync(process.env.ANDROID_JAR)) {
    return process.env.ANDROID_JAR;
  }
  const defaultJar = path.join(ANDROID_SDK, 'platforms', 'android-36', 'android.jar');
  if (fs.existsSync(defaultJar)) return defaultJar;
  const platformsBase = path.join(ANDROID_SDK, 'platforms');
  if (fs.existsSync(platformsBase)) {
    const platforms = fs.readdirSync(platformsBase).sort().reverse();
    for (const p of platforms) {
      const jarPath = path.join(platformsBase, p, 'android.jar');
      if (fs.existsSync(jarPath)) return jarPath;
    }
  }
  return defaultJar;
}

const ANDROID_BUILD_TOOLS = getBuildToolsDir();
const ANDROID_JAR = getAndroidJar();
const KEYSTORE = process.env.KEYSTORE || path.join(__dirname, '..', 'tools', 'release.jks');

const JAVA = JDK_BIN && fs.existsSync(path.join(JDK_BIN, 'java.exe')) ? path.join(JDK_BIN, 'java.exe') : 'java';
const JAVAC = JDK_BIN && fs.existsSync(path.join(JDK_BIN, 'javac.exe')) ? path.join(JDK_BIN, 'javac.exe') : 'javac';
const JAR = JDK_BIN && fs.existsSync(path.join(JDK_BIN, 'jar.exe')) ? path.join(JDK_BIN, 'jar.exe') : 'jar';
const AAPT2 = path.join(ANDROID_BUILD_TOOLS, 'aapt2.exe');
const ZIPALIGN = path.join(ANDROID_BUILD_TOOLS, 'zipalign.exe');
const D8_JAR = path.join(ANDROID_BUILD_TOOLS, 'lib', 'd8.jar');
const APKSIGNER_JAR = path.join(ANDROID_BUILD_TOOLS, 'lib', 'apksigner.jar');

const EXEC_ENV = {
  ...process.env,
  ...(JAVA_HOME_PATH ? { JAVA_HOME: JAVA_HOME_PATH } : {}),
  PATH: JDK_BIN ? `${JDK_BIN};${process.env.PATH}` : process.env.PATH
};

const MIPMAP_SIZES = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192
};

async function buildApk(config, onProgress) {
  const buildId = config.buildId || ('build_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8));
  const workDir = path.join(__dirname, '..', 'outputs', buildId);
  fs.mkdirSync(workDir, { recursive: true });

  const progress = (step, title, details = '') => {
    if (onProgress) onProgress({ step, title, details, buildId });
  };

  try {
    progress(1, 'Validating App Configuration', `Target URL: ${config.url}`);

    // Package name validation & sanitation
    let packageName = (config.packageName || 'com.example.app').trim().toLowerCase();
    packageName = packageName.replace(/[^a-z0-9_.]/g, '');
    const packageParts = packageName.split('.');
    if (packageParts.length < 2) packageName = 'com.' + packageName;

    const appName = config.appName || 'My Native App';
    const versionName = config.versionName || '1.0.0';
    const versionCode = parseInt(config.versionCode, 10) || 1;
    const targetUrl = config.url || 'https://google.com';
    const splashDuration = parseInt(config.splashDuration, 10) || 2000;
    const splashAnimation = config.splashAnimation || 'zoom';
    const splashBgStart = config.splashBgStart || '#0F172A';
    const splashBgEnd = config.splashBgEnd || '#1E293B';
    const splashSubtitle = config.splashSubtitle || '';
    const statusBarColor = config.statusBarColor || '#1D4ED8';
    const primaryColor = config.primaryColor || '#2563EB';
    const enablePullToRefresh = config.enablePullToRefresh !== false;
    const enableDoubleBackExit = config.enableDoubleBackExit !== false;
    const exitToastMessage = config.exitToastMessage || 'Press back again to exit';
    const offlineTitle = config.offlineTitle || 'No Internet Connection';
    const offlineDesc = config.offlineDesc || 'Please check your connection and tap retry.';
    const offlineRetry = config.offlineRetry || 'Tap to Retry';

    const templateDir = path.join(__dirname, '..', 'template');

    // 1. Copy template res to workDir
    const resDir = path.join(workDir, 'res');
    fs.cpSync(path.join(templateDir, 'res'), resDir, { recursive: true });

    // 2. Setup App Icons
    const iconLabel = config.iconBuffer 
      ? `Applied custom logo (${config.iconSourceName || 'Custom'})` 
      : 'Using engine default icon';
    progress(2, 'Generating Multi-Density App Icons', iconLabel);

    if (config.iconBuffer) {
      try {
        for (const [folder, size] of Object.entries(MIPMAP_SIZES)) {
          const destFolder = path.join(resDir, folder);
          if (!fs.existsSync(destFolder)) fs.mkdirSync(destFolder, { recursive: true });
          
          // Standard square/adaptive icon
          await sharp(config.iconBuffer)
            .resize(size, size, { fit: 'cover' })
            .png()
            .toFile(path.join(destFolder, 'ic_launcher.png'));

          // Round icon
          await sharp(config.iconBuffer)
            .resize(size, size, { fit: 'cover' })
            .png()
            .toFile(path.join(destFolder, 'ic_launcher_round.png'));
        }

        // Splash screen logo
        await sharp(config.iconBuffer)
          .resize(384, 384, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toFile(path.join(resDir, 'drawable', 'splash_logo.png'));
      } catch (iconErr) {
        console.error('Error processing custom icon with sharp:', iconErr.message);
      }
    }

    // 3. Customize Colors & Strings
    progress(3, 'Configuring Native XML & Resources', 'Injecting theme colors, splash gradients & offline messages');
    
    // colors.xml
    const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">${primaryColor}</color>
    <color name="colorPrimaryDark">${statusBarColor}</color>
    <color name="colorAccent">${primaryColor}</color>
    <color name="statusBarColor">${statusBarColor}</color>
    <color name="splash_bg_start">${splashBgStart}</color>
    <color name="splash_bg_end">${splashBgEnd}</color>
    <color name="splash_title_color">#FFFFFF</color>
    <color name="splash_subtitle_color">#94A3B8</color>
    <color name="offline_bg">#F8FAFC</color>
    <color name="offline_text">#1E293B</color>
    <color name="offline_subtext">#64748B</color>
    <color name="offline_button">${primaryColor}</color>
    <color name="offline_button_text">#FFFFFF</color>
</resources>`;
    fs.writeFileSync(path.join(resDir, 'values', 'colors.xml'), colorsXml);

    // strings.xml
    const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(appName)}</string>
    <string name="exit_message">${escapeXml(exitToastMessage)}</string>
    <string name="offline_title">${escapeXml(offlineTitle)}</string>
    <string name="offline_desc">${escapeXml(offlineDesc)}</string>
    <string name="offline_retry">${escapeXml(offlineRetry)}</string>
</resources>`;
    fs.writeFileSync(path.join(resDir, 'values', 'strings.xml'), stringsXml);

    // activity_splash.xml subtitle
    let splashLayout = fs.readFileSync(path.join(resDir, 'layout', 'activity_splash.xml'), 'utf8');
    splashLayout = splashLayout.replace('android:text=""', `android:text="${escapeXml(splashSubtitle)}"`);
    fs.writeFileSync(path.join(resDir, 'layout', 'activity_splash.xml'), splashLayout);

    // 4. Configure AndroidManifest.xml
    let manifest = fs.readFileSync(path.join(templateDir, 'AndroidManifest.xml'), 'utf8');
    manifest = manifest.replace(/PACKAGE_NAME/g, packageName)
                       .replace(/VERSION_CODE/g, versionCode.toString())
                       .replace(/VERSION_NAME/g, versionName);
    fs.writeFileSync(path.join(workDir, 'AndroidManifest.xml'), manifest);

    // 5. Setup Java Source Files with Target Package
    const packageSubPath = packageName.replace(/\./g, path.sep);
    const srcDir = path.join(workDir, 'src');
    const targetJavaDir = path.join(srcDir, packageSubPath);
    fs.mkdirSync(targetJavaDir, { recursive: true });

    // Copy Java source files from template and adjust package name
    const templateJavaDir = path.join(templateDir, 'src', 'com', 'weptonative', 'app');
    const javaFiles = fs.readdirSync(templateJavaDir).filter(f => f.endsWith('.java'));

    for (const f of javaFiles) {
      let content = fs.readFileSync(path.join(templateJavaDir, f), 'utf8');
      // Replace package
      content = content.replace(/^package\s+com\.weptonative\.app;/m, `package ${packageName};`);
      // Replace references to R
      content = content.replace(/com\.weptonative\.app\.PullToRefreshView/g, `${packageName}.PullToRefreshView`);
      content = content.replace(/PACKAGE_NAME/g, packageName);
      
      if (f === 'MainActivity.java') {
        content = content.replace(/TARGET_URL\s*=\s*"[^"]*"/, `TARGET_URL = "${escapeJavaString(targetUrl)}"`);
        content = content.replace(/ENABLE_PULL_TO_REFRESH\s*=\s*true/, `ENABLE_PULL_TO_REFRESH = ${enablePullToRefresh}`);
        content = content.replace(/ENABLE_DOUBLE_BACK_EXIT\s*=\s*true/, `ENABLE_DOUBLE_BACK_EXIT = ${enableDoubleBackExit}`);
        content = content.replace(/EXIT_TOAST_MESSAGE\s*=\s*"[^"]*"/, `EXIT_TOAST_MESSAGE = "${escapeJavaString(exitToastMessage)}"`);
      }

      if (f === 'SplashActivity.java') {
        content = content.replace(/SPLASH_DURATION\s*=\s*\d+/, `SPLASH_DURATION = ${splashDuration}`);
        content = content.replace(/ANIMATION_TYPE\s*=\s*"[^"]*"/, `ANIMATION_TYPE = "${splashAnimation}"`);
      }

      fs.writeFileSync(path.join(targetJavaDir, f), content);
    }

    // 6. AAPT2 Compile & Link
    progress(4, 'Compiling & Linking Android Resources', 'Running AAPT2 compiler');
    const compiledResZip = path.join(workDir, 'compiled_res.zip');
    const unalignedApk = path.join(workDir, 'unaligned.apk');
    const alignedApk = path.join(workDir, 'aligned.apk');
    const finalApk = path.join(workDir, `${sanitizeFilename(appName)}_production.apk`);
    const binDir = path.join(workDir, 'bin');
    fs.mkdirSync(binDir, { recursive: true });

    execSync(`"${AAPT2}" compile --dir "${resDir}" -o "${compiledResZip}"`, { env: EXEC_ENV, stdio: 'pipe' });
    execSync(`"${AAPT2}" link -I "${ANDROID_JAR}" --manifest "${path.join(workDir, 'AndroidManifest.xml')}" -o "${unalignedApk}" "${compiledResZip}" --java "${srcDir}" --auto-add-overlay`, { env: EXEC_ENV, stdio: 'pipe' });

    // 7. Java Compilation (javac)
    progress(5, 'Compiling Native Java Classes', 'Compiling WebView client, hardware back handlers & splash logic');
    const javaSrcPaths = fs.readdirSync(targetJavaDir)
      .filter(f => f.endsWith('.java'))
      .map(f => `"${path.join(targetJavaDir, f)}"`)
      .join(' ');
    execSync(`"${JAVAC}" -cp "${ANDROID_JAR}" ${javaSrcPaths} -d "${binDir}"`, { env: EXEC_ENV, stdio: 'pipe' });

    // 8. DEX Compilation (d8 via direct java execution)
    progress(6, 'Converting to Android DEX Bytecode', 'Executing D8 dexer for Min API 24 (Android 7+)');
    const classFiles = getAllFiles(path.join(binDir, packageSubPath)).filter(f => f.endsWith('.class'));
    const quotedClasses = classFiles.map(c => `"${c}"`).join(' ');
    execSync(`"${JAVA}" -cp "${D8_JAR}" com.android.tools.r8.D8 --min-api 24 --output "${binDir}" ${quotedClasses}`, { env: EXEC_ENV, stdio: 'pipe' });

    // 9. Packaging DEX into unaligned APK
    progress(7, 'Packaging Native Binaries into APK', 'Injecting classes.dex into APK container');
    execSync(`"${JAR}" uf "${unalignedApk}" -C "${binDir}" classes.dex`, { env: EXEC_ENV, stdio: 'pipe' });

    // 10. Zipalign (4-byte alignment)
    progress(8, 'Optimizing & Aligning APK', 'Zipalign 4-byte boundary optimization');
    execSync(`"${ZIPALIGN}" -v -p 4 "${unalignedApk}" "${alignedApk}"`, { env: EXEC_ENV, stdio: 'pipe' });

    // 11. Production Signing (apksigner via direct java execution)
    progress(9, 'Signing with Production Release Keystore', 'Applying V2 and V3 cryptographic signatures');
    execSync(`"${JAVA}" -jar "${APKSIGNER_JAR}" sign --ks "${KEYSTORE}" --ks-key-alias apprelease --ks-pass pass:android123 --key-pass pass:android123 --out "${finalApk}" "${alignedApk}"`, { env: EXEC_ENV, stdio: 'pipe' });

    // Verify signature
    const verifyOutput = execSync(`"${JAVA}" -jar "${APKSIGNER_JAR}" verify -v "${finalApk}"`, { env: EXEC_ENV }).toString();

    // Calculate file stats & SHA256 checksum
    const stats = fs.statSync(finalApk);
    const fileBuffer = fs.readFileSync(finalApk);
    const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    // 12. Create complete Android Studio Project ZIP for developer export
    progress(10, 'Creating Android Studio Source Code Package', 'Bundling build.gradle, manifests, java & drawables');
    const projectZipPath = path.join(workDir, `${sanitizeFilename(appName)}_AndroidStudio_Project.zip`);
    await createAndroidStudioZip(workDir, projectZipPath, {
      appName,
      packageName,
      versionCode,
      versionName,
      targetUrl,
      primaryColor,
      statusBarColor
    });

    // 13. Generate QR Code for direct download
    const qrDataUrl = await qrcode.toDataURL(`/api/download/${buildId}/apk`, {
      width: 280,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' }
    });

    progress(100, 'Build Completed Successfully!', 'Production APK is ready for download');

    return {
      success: true,
      buildId,
      appName,
      packageName,
      versionName,
      versionCode,
      targetUrl,
      fileSizeKb: (stats.size / 1024).toFixed(1),
      fileSizeBytes: stats.size,
      apkFilename: path.basename(finalApk),
      apkPath: finalApk,
      projectZipPath,
      sha256,
      qrDataUrl,
      minSdk: 24,
      targetSdk: 35,
      signatureVerified: verifyOutput.includes('true')
    };

  } catch (err) {
    console.error('Build failed with error:', err);
    progress(-1, 'Build Failed', err.message);
    throw err;
  }
}

function getAllFiles(dirPath, arrayOfFiles = []) {
  if (!fs.existsSync(dirPath)) return arrayOfFiles;
  const files = fs.readdirSync(dirPath);
  files.forEach(file => {
    const full = path.join(dirPath, file);
    if (fs.statSync(full).isDirectory()) {
      arrayOfFiles = getAllFiles(full, arrayOfFiles);
    } else {
      arrayOfFiles.push(full);
    }
  });
  return arrayOfFiles;
}

function escapeXml(unsafe) {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeJavaString(str) {
  if (!str) return '';
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function sanitizeFilename(name) {
  return (name || 'App').replace(/[^a-zA-Z0-9_-]/g, '_');
}

// Generate complete Android Studio gradle project ZIP
function createAndroidStudioZip(workDir, zipFilePath, metadata) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipFilePath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    // Root build.gradle
    archive.append(`
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath 'com.android.tools.build:gradle:8.2.2'
    }
}
allprojects {
    repositories {
        google()
        mavenCentral()
    }
}
task clean(type: Delete) {
    delete rootProject.buildDir
}
`, { name: 'build.gradle' });

    // settings.gradle
    archive.append(`
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${metadata.appName}"
include ':app'
`, { name: 'settings.gradle' });

    // gradle.properties
    archive.append(`
org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.enableJetifier=true
`, { name: 'gradle.properties' });

    // app/build.gradle
    archive.append(`
plugins {
    id 'com.android.application'
}

android {
    namespace '${metadata.packageName}'
    compileSdk 35

    defaultConfig {
        applicationId "${metadata.packageName}"
        minSdk 24
        targetSdk 35
        versionCode ${metadata.versionCode}
        versionName "${metadata.versionName}"
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
    compileOptions {
        sourceCompatibility JavaVersion.VERSION_1_8
        targetCompatibility JavaVersion.VERSION_1_8
    }
}

dependencies {
    implementation 'androidx.appcompat:appcompat:1.6.1'
    implementation 'com.google.android.material:material:1.11.0'
}
`, { name: 'app/build.gradle' });

    // app/proguard-rules.pro
    archive.append(`# Proguard rules
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
`, { name: 'app/proguard-rules.pro' });

    // app/src/main/AndroidManifest.xml
    archive.file(path.join(workDir, 'AndroidManifest.xml'), { name: 'app/src/main/AndroidManifest.xml' });

    // app/src/main/res/
    archive.directory(path.join(workDir, 'res'), 'app/src/main/res');

    // app/src/main/java/
    archive.directory(path.join(workDir, 'src'), 'app/src/main/java');

    archive.finalize();
  });
}

module.exports = {
  buildApk
};
