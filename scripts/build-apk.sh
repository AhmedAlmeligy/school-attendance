#!/usr/bin/env bash
#
# Build the release APK:  npm run apk
#
# Windows long paths are disabled on this machine (LongPathsEnabled=0), so the
# project is mirrored to a short path (D:\sa), the release APK is built there,
# and it is copied back to the project root and docs/ (the site download).
#
# Environment: BUILD_ROOT  short-path build folder (default: /d/sa)
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_ROOT="${BUILD_ROOT:-/d/sa}"

die() { printf '\n\nerror: %s\n' "$1" >&2; exit 1; }
step() { printf '\n==> %s\n' "$1"; }

command -v node >/dev/null || die "node is required but was not found on PATH"
[ -f "$PROJECT_ROOT/app.json" ] || die "app.json not found in $PROJECT_ROOT"
[ -d "$(dirname "$BUILD_ROOT")" ] || die "build folder parent does not exist: $(dirname "$BUILD_ROOT") (set BUILD_ROOT to a folder on a short path)"

APP_VERSION="$(node -p "require('$PROJECT_ROOT/app.json').expo.version")"
APP_VERSION_CODE="$(node -p "require('$PROJECT_ROOT/app.json').expo.android.versionCode")"

step "Mirroring $PROJECT_ROOT -> $BUILD_ROOT"
# Everything generated lives only in the build folder. Notably .gradle (Gradle's
# up-to-date state) and .kotlin (incremental caches): copying older copies of
# them back from the project folder makes every build redo all ~250 tasks.
# /XD applies to the copy and to the /MIR purge alike.
mirror_rc=0
MSYS2_ARG_CONV_EXCL='*' robocopy "$(cygpath -w "$PROJECT_ROOT")" "$(cygpath -w "$BUILD_ROOT")" /MIR \
  /XD node_modules .git .expo build .cxx .gradle .kotlin docs deploy public \
  /XF '*.apk' '*.log' \
  /R:1 /W:1 /NFL /NDL /NJH /NJS /NP || mirror_rc=$?
# 0 = nothing to do, 1-7 = files copied/removed, 8+ = failure.
[ "$mirror_rc" -lt 8 ] || die "robocopy failed with exit code $mirror_rc"

[ -f "$PROJECT_ROOT/google-services.json" ] ||
  printf 'note: no google-services.json in the project - building without FCM push.\n'

step "Syncing JavaScript dependencies in the build folder"
# The stamp sits inside node_modules because /MIR purges anything beside it.
DEPS_STAMP_FILE="$BUILD_ROOT/node_modules/.deps-stamp"
DEPS_STAMP="$( { cat "$PROJECT_ROOT/package.json" "$PROJECT_ROOT/package-lock.json" 2>/dev/null || true; } | sha256sum | cut -d' ' -f1)"
if [ ! -f "$BUILD_ROOT/node_modules/react-native/package.json" ] ||
  [ "$(cat "$DEPS_STAMP_FILE" 2>/dev/null)" != "$DEPS_STAMP" ]; then
  printf 'installing dependencies (slow only when they changed)...\n'
  ( cd "$BUILD_ROOT" && npm install --no-audit --no-fund ) || die "npm install failed in $BUILD_ROOT"
  printf '%s' "$DEPS_STAMP" > "$DEPS_STAMP_FILE"
else
  printf 'dependencies already up to date\n'
fi

step "Building release APK (version $APP_VERSION / versionCode $APP_VERSION_CODE)"
APK_SOURCE="$BUILD_ROOT/android/app/build/outputs/apk/release/app-release.apk"
GRADLE_LOG="$BUILD_ROOT/gradle-build.log"
STARTED="$(date +%s)"

# The vital lint tasks fail on this machine (locked lint jar in the Gradle
# cache), so they stay skipped.
set +e
( cd "$BUILD_ROOT/android" && sh ./gradlew assembleRelease \
    -PreactNativeArchitectures=arm64-v8a,armeabi-v7a \
    -x lintVitalRelease -x lintVitalAnalyzeRelease \
    --console=plain ) 2>&1 | tee "$GRADLE_LOG"
GRADLE_RC=${PIPESTATUS[0]}
set -e
if [ "$GRADLE_RC" -ne 0 ]; then
  printf '\n--- last lines of %s ---\n' "$GRADLE_LOG"
  tail -40 "$GRADLE_LOG"
  die "Gradle build failed (exit $GRADLE_RC). Full log: $GRADLE_LOG"
fi

[ -f "$APK_SOURCE" ] || die "Gradle reported success but produced no APK at $APK_SOURCE"
# An unchanged tree leaves :app:packageRelease UP-TO-DATE and its APK untouched,
# so an APK older than this run is a reused build, not a stale one.
[ "$(stat -c %Y "$APK_SOURCE")" -ge "$STARTED" ] ||
  printf 'nothing changed - reusing the APK Gradle built earlier\n'

step "Copying the APK into place"
VERSIONED_APK="$PROJECT_ROOT/School Attendance v$APP_VERSION.apk"
DOCS_APK="$PROJECT_ROOT/docs/School-Attendance.apk"
DOCS_VERSIONED_APK="$PROJECT_ROOT/docs/School-Attendance-$APP_VERSION.apk"
mkdir -p "$PROJECT_ROOT/docs" # fresh checkout without the web assets
# Drop any previously published versioned APKs so docs/ only carries the current one.
rm -f "$PROJECT_ROOT"/docs/School-Attendance-*.apk
cp -f "$APK_SOURCE" "$VERSIONED_APK"
cp -f "$APK_SOURCE" "$DOCS_APK"
cp -f "$APK_SOURCE" "$DOCS_VERSIONED_APK"
printf '  %s (%s)\n' "$VERSIONED_APK" "$(du -h "$APK_SOURCE" | cut -f1)"
printf '  %s (site download, stable path)\n' "$DOCS_APK"
printf '  %s (site download, cache-proof path)\n' "$DOCS_VERSIONED_APK"

# Confirm the APK really carries the version declared in app.json.
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
[ -n "$SDK" ] || SDK="$(cygpath -u "${LOCALAPPDATA:-}")/Android/Sdk"
AAPT="$(ls -1 "$SDK"/build-tools/*/aapt.exe 2>/dev/null | tail -1 || true)"
if [ -n "$AAPT" ]; then
  BADGING="$("$AAPT" dump badging "$APK_SOURCE" 2>/dev/null | head -1 || true)"
  printf '  %s\n' "$BADGING"
  case "$BADGING" in
    *"versionCode='$APP_VERSION_CODE'"*"versionName='$APP_VERSION'"*) ;;
    *) printf 'warning: APK version does not match app.json (%s / %s)\n' "$APP_VERSION" "$APP_VERSION_CODE" ;;
  esac
fi

printf '\nDone. Install from %s\n' "$VERSIONED_APK"
