import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const androidDir = path.resolve(process.cwd(), 'android');
if (!fs.existsSync(androidDir)) {
  console.error('Android project folder not found. Run "npx cap add android" first.');
  process.exit(1);
}

const isWin = process.platform === 'win32';
const env = { ...process.env };

function resolveAndroidSdk() {
  const candidates = [
    env.ANDROID_HOME,
    env.ANDROID_SDK_ROOT,
    isWin && env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Android', 'Sdk') : null,
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
  ].filter(Boolean);

  return candidates.find((dir) => fs.existsSync(dir)) ?? null;
}

function discoverInstalledJdks() {
  const roots = [
    path.join(os.homedir(), '.jdks'),
    isWin ? 'C:\\Program Files\\Java' : null,
    isWin ? 'C:\\Program Files\\Eclipse Adoptium' : null,
    isWin ? 'C:\\Program Files\\Android\\Android Studio\\jbr' : null,
    process.platform === 'darwin'
      ? '/Applications/Android Studio.app/Contents/jbr/Contents/Home'
      : null,
  ].filter(Boolean);

  const found = new Set();
  const javaBin = isWin ? path.join('bin', 'java.exe') : path.join('bin', 'java');

  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    if (fs.existsSync(path.join(root, javaBin))) {
      found.add(root);
      continue;
    }
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const candidate = path.join(root, entry.name);
        if (fs.existsSync(path.join(candidate, javaBin))) {
          found.add(candidate);
        }
      }
    } catch {
      // Ignore unreadable directories
    }
  }
  return Array.from(found);
}

function resolveJavaHome(jdks) {
  if (env.JAVA_HOME && fs.existsSync(env.JAVA_HOME)) {
    return env.JAVA_HOME;
  }
  // Prefer Android Studio JBR (JDK 25) or a local JDK 21 installation
  const studioJbr = isWin
    ? 'C:\\Program Files\\Android\\Android Studio\\jbr'
    : '/Applications/Android Studio.app/Contents/jbr/Contents/Home';
  if (fs.existsSync(studioJbr)) return studioJbr;
  const jdk21 = jdks.find((d) => /21/.test(path.basename(d)));
  return jdk21 ?? jdks[0] ?? null;
}

const sdkDir = resolveAndroidSdk();
if (sdkDir) {
  env.ANDROID_HOME = sdkDir;
  env.ANDROID_SDK_ROOT = sdkDir;
}

const discoveredJdks = discoverInstalledJdks();
const javaHome = resolveJavaHome(discoveredJdks);
if (javaHome) {
  env.JAVA_HOME = javaHome;
}

if (!env.GRADLE_OPTS) {
  env.GRADLE_OPTS = '-Djava.net.preferIPv4Stack=true';
}

const tasks = process.argv.slice(2);
const baseArgs = tasks.length > 0 ? tasks : ['assembleDebug'];

// Register discovered local JDKs (e.g. ~/.jdks/jbr-21.0.11 for @capacitor/local-notifications jvmToolchain(21))
// so Gradle does not need to download a separate JDK toolchain over the network.
const hasToolchainProp = baseArgs.some((a) =>
  a.startsWith('-Porg.gradle.java.installations.paths='),
);
const gradleArgs =
  !hasToolchainProp && discoveredJdks.length > 0
    ? [`-Porg.gradle.java.installations.paths=${discoveredJdks.join(',')}`, ...baseArgs]
    : baseArgs;

const gradlew = isWin ? 'gradlew.bat' : './gradlew';

const result = spawnSync(gradlew, gradleArgs, {
  cwd: androidDir,
  env,
  stdio: 'inherit',
  shell: isWin,
});

process.exit(result.status ?? 1);
