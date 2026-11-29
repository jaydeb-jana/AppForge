const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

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

const AAPT2 = path.join(ANDROID_BUILD_TOOLS, 'aapt2.exe');
const D8_JAR = path.join(ANDROID_BUILD_TOOLS, 'lib', 'd8.jar');
const ZIPALIGN = path.join(ANDROID_BUILD_TOOLS, 'zipalign.exe');
const APKSIGNER_JAR = path.join(ANDROID_BUILD_TOOLS, 'lib', 'apksigner.jar');
const JAVA = JDK_BIN && fs.existsSync(path.join(JDK_BIN, 'java.exe')) ? path.join(JDK_BIN, 'java.exe') : 'java';
const JAVAC = JDK_BIN && fs.existsSync(path.join(JDK_BIN, 'javac.exe')) ? path.join(JDK_BIN, 'javac.exe') : 'javac';
const JAR = JDK_BIN && fs.existsSync(path.join(JDK_BIN, 'jar.exe')) ? path.join(JDK_BIN, 'jar.exe') : 'jar';

const testDir = path.join(__dirname, '..', 'build_test');
if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
fs.mkdirSync(testDir, { recursive: true });

const templateDir = path.join(__dirname, '..', 'template');
// Copy template to testDir
fs.cpSync(path.join(templateDir, 'res'), path.join(testDir, 'res'), { recursive: true });
fs.cpSync(path.join(templateDir, 'src'), path.join(testDir, 'src'), { recursive: true });

// Prepare AndroidManifest.xml
let manifest = fs.readFileSync(path.join(templateDir, 'AndroidManifest.xml'), 'utf8');
manifest = manifest.replace(/PACKAGE_NAME/g, 'com.weptonative.app')
                   .replace(/VERSION_CODE/g, '1')
                   .replace(/VERSION_NAME/g, '1.0.0');
fs.writeFileSync(path.join(testDir, 'AndroidManifest.xml'), manifest);

const binDir = path.join(testDir, 'bin');
fs.mkdirSync(binDir, { recursive: true });

const compiledRes = path.join(testDir, 'compiled_res.zip');
const unalignedApk = path.join(testDir, 'unaligned.apk');
const alignedApk = path.join(testDir, 'aligned.apk');
const finalApk = path.join(testDir, 'output_signed.apk');

const env = {
  ...process.env,
  ...(JAVA_HOME_PATH ? { JAVA_HOME: JAVA_HOME_PATH } : {}),
  PATH: JDK_BIN ? `${JDK_BIN};${process.env.PATH}` : process.env.PATH
};

console.log('1. Compiling resources with aapt2...');
execSync(`"${AAPT2}" compile --dir "${path.join(testDir, 'res')}" -o "${compiledRes}"`, { env, stdio: 'inherit' });

console.log('2. Linking APK & generating R.java...');
execSync(`"${AAPT2}" link -I "${ANDROID_JAR}" --manifest "${path.join(testDir, 'AndroidManifest.xml')}" -o "${unalignedApk}" "${compiledRes}" --java "${path.join(testDir, 'src')}" --auto-add-overlay`, { env, stdio: 'inherit' });

console.log('3. Compiling Java sources with javac...');
const javaFiles = fs.readdirSync(path.join(testDir, 'src', 'com', 'weptonative', 'app'))
  .filter(f => f.endsWith('.java'))
  .map(f => `"${path.join(testDir, 'src', 'com', 'weptonative', 'app', f)}"`)
  .join(' ');
execSync(`"${JAVAC}" -cp "${ANDROID_JAR}" ${javaFiles} -d "${binDir}"`, { env, stdio: 'inherit' });

console.log('4. Converting class files to DEX with d8...');
function getAllFiles(dirPath, arrayOfFiles = []) {
  const files = fs.readdirSync(dirPath);
  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    if (fs.statSync(fullPath).isDirectory()) {
      getAllFiles(fullPath, arrayOfFiles);
    } else {
      arrayOfFiles.push(fullPath);
    }
  }
  return arrayOfFiles;
}
const classFiles = getAllFiles(path.join(binDir, 'com', 'weptonative', 'app')).filter(f => f.endsWith('.class'));
const quotedClasses = classFiles.map(c => `"${c}"`).join(' ');
execSync(`"${JAVA}" -cp "${D8_JAR}" com.android.tools.r8.D8 --min-api 24 --output "${binDir}" ${quotedClasses}`, { env, stdio: 'inherit' });

console.log('5. Packaging DEX into APK...');
execSync(`"${JAR}" uf "${unalignedApk}" -C "${binDir}" classes.dex`, { env, stdio: 'inherit' });

console.log('6. Aligning APK with zipalign...');
execSync(`"${ZIPALIGN}" -v -p 4 "${unalignedApk}" "${alignedApk}"`, { env, stdio: 'inherit' });

console.log('7. Signing APK with apksigner (Production Signature)...');
execSync(`"${JAVA}" -jar "${APKSIGNER_JAR}" sign --ks "${KEYSTORE}" --ks-key-alias apprelease --ks-pass pass:android123 --key-pass pass:android123 --out "${finalApk}" "${alignedApk}"`, { env, stdio: 'inherit' });

console.log('8. Verifying APK signature...');
execSync(`"${JAVA}" -jar "${APKSIGNER_JAR}" verify -v "${finalApk}"`, { env, stdio: 'inherit' });

const stats = fs.statSync(finalApk);
console.log(`\n🎉 SUCCESS! Generated Production APK: ${finalApk}`);
console.log(`File Size: ${(stats.size / 1024).toFixed(1)} KB`);
