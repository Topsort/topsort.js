#!/usr/bin/env bash
# Build the harness debug APK, install it on a booted emulator, and run Maestro.
# The emulator itself is started by CI (or by you) before this script installs the app.
set -euo pipefail

root="$(cd "$(dirname "$0")/../../.." && pwd)"
harness="${root}/packages/react-native/e2e/harness"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
if [[ -n "${sdk}" ]]; then
  export PATH="${sdk}/platform-tools:${sdk}/emulator:${HOME}/.bun/bin:${PATH}"
else
  export PATH="${HOME}/.bun/bin:${PATH}"
fi
export EXPO_NO_TELEMETRY=1
export CI=1

if ! command -v adb >/dev/null 2>&1; then
  echo "adb is not on PATH. Install Android platform-tools (or set ANDROID_SDK_ROOT) and boot an emulator first."
  exit 1
fi
if ! command -v bun >/dev/null 2>&1; then
  echo "bun is not on PATH."
  exit 1
fi
if ! command -v maestro >/dev/null 2>&1; then
  echo "maestro is not on PATH."
  exit 1
fi

cd "${root}"
bun install --frozen-lockfile
bun run --cwd packages/react-native build

cd "${harness}"
npm ci
rm -rf android
npx expo prebuild --platform android --no-install

manifest="android/app/src/main/AndroidManifest.xml"
if ! grep -q 'android:usesCleartextTraffic="true"' "${manifest}"; then
  echo "AndroidManifest is missing usesCleartextTraffic, so the emulator cannot reach the mock."
  exit 1
fi

# Debug builds skip the JS bundle unless this list is empty. Embed it so the
# emulator does not need a Metro server. Edit with bun so macOS and Linux
# agree, then fail if the setting did not land.
gradle_file="android/app/build.gradle"
GRADLE_FILE="${gradle_file}" bun -e '
const fs = require("node:fs");
const path = process.env.GRADLE_FILE;
const source = fs.readFileSync(path, "utf8");
const needle = "react {";
if (!source.includes(needle)) {
  console.error("build.gradle has no react block, so the JS bundle would be left out.");
  process.exit(1);
}
if (!source.includes("debuggableVariants = []")) {
  const index = source.indexOf(needle);
  const updated =
    source.slice(0, index) +
    "react {\n    debuggableVariants = []" +
    source.slice(index + needle.length);
  fs.writeFileSync(path, updated);
}
'
if ! grep -q 'debuggableVariants = \[\]' "${gradle_file}"; then
  echo "build.gradle is missing debuggableVariants = [], so the debug APK would ship without the JS bundle."
  exit 1
fi

export GRADLE_OPTS="${GRADLE_OPTS:--Dorg.gradle.jvmargs=-Xmx2g -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8}"
cd android
chmod +x ./gradlew
./gradlew assembleDebug --no-daemon

apk="app/build/outputs/apk/debug/app-debug.apk"
if [[ ! -f "${apk}" ]]; then
  echo "Debug APK was not produced at ${apk}"
  exit 1
fi

echo "Waiting for the emulator to finish booting."
adb wait-for-device
boot=""
for _ in $(seq 1 180); do
  boot="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  if [[ "${boot}" == "1" ]]; then
    break
  fi
  sleep 2
done
if [[ "${boot}" != "1" ]]; then
  echo "Emulator did not finish booting."
  adb devices || true
  exit 1
fi

adb install -r -d "${apk}"

mock_pid=""
cleanup() {
  if [[ -n "${mock_pid}" ]]; then
    kill "${mock_pid}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

cd "${root}"
mock_log="${TMPDIR:-/tmp}/topsort-e2e-mock.log"
bun packages/react-native/e2e/mock-server.ts >"${mock_log}" 2>&1 &
mock_pid="$!"

ready=""
for _ in $(seq 1 50); do
  if curl -fsS "http://127.0.0.1:4010/health" >/dev/null; then
    ready="1"
    break
  fi
  sleep 0.2
done
if [[ "${ready}" != "1" ]]; then
  echo "Mock server did not start."
  cat "${mock_log}" || true
  exit 1
fi

set +e
maestro test "${root}/packages/react-native/e2e/maestro"
status="$?"
set -e
if [[ "${status}" -ne 0 ]]; then
  echo "Maestro failed."
  adb logcat -d -t 200 || true
  exit "${status}"
fi
