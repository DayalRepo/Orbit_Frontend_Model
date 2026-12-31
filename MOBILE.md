# Orbit Mobile (Android & iOS)

Orbit is packaged for native **Android** (Play Store) and **iOS** (App Store) using **Capacitor 9**, sharing the React 19 + Tailwind CSS v4 + Three.js codebase while calibrating typography, icon weights, avatar sizing, shadows, safe areas, haptics, hardware back navigation, deep links (`orbit://`), and camera/file bridges per platform.

## Platform Design System (iOS HIG & Android Material 3) — v1.1.0
- **iOS (`.platform-ios`)**: Native `SF Pro` (`-apple-system`), `15px` body / `16px` section / `20px` title, crisp `0.5px` hairline borders, `44px` minimum touch targets, `OrbitBridgeViewController` (disables bounce, `contentInsetAdjustmentBehavior = .never`, theme-matched backdrop, auto-reloads WebView if iOS terminates WebGL content process), `Keyboard.resize: 'native'` + `autoBackdropColor: 'dom'` (zero white flash behind Dark Mode keyboard), `App.entitlements` (APNs), shared `App.xcscheme`, and `PrivacyInfo.xcprivacy`.
- **Android (`.platform-android`)**: Native `Roboto`, `14px` body / `15px` section / `20px` title, Material elevation shadows, `48dp` touch targets, single-owner `MainActivity.java` `DecorView` `WindowInsetsCompat` (`systemBars | displayCutout | ime`) edge-to-edge handler with `SystemBars.insetsHandling: 'disable'` (zero double-padding above the keyboard on Android 10–16+ / Chromium WebView >= 139), `OrbitSystemChromePlugin` syncing `#F7F6F3` Light / `#131312` Dark status & nav bar backgrounds + icon contrast regardless of OS theme, `SplashScreen.installSplashScreen(this)`, strict HTTPS `network_security_config.xml`, R8/ProGuard rules, and Gradle 9 compliant build files.
- **Codes & Tabular Metrics**: `Inter Variable` with OpenType `'cv05'`, `'cv08'` and `tabular-nums` (`.font-code` / `.tnum`) so codes like `TASK-1031`, `NEED-4012`, `NCR-041`, and `INV-5011` stay unambiguous.
- **Browser Preview**: Append `?platform=ios` or `?platform=android` in `npm run dev` to preview platform styling in desktop DevTools.

## Local Android Builds (Windows)
1. Install dependencies, run tests, build web assets, and sync Capacitor:
   ```powershell
   npm ci
   npx tsc -b
   npm test
   npm run build
   npx cap sync
   ```
2. Run Android Lint, Unit Tests, and Build Debug APK / Release APK / Release AAB:
   ```powershell
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   cd android
   .\gradlew.bat lintDebug testDebugUnitTest assembleDebug assembleRelease bundleRelease --no-daemon
   ```
3. Install on a connected USB Android device:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices -l
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell am start -n com.orbit.app/.MainActivity
   ```

## Automated GitHub CI/CD (Web, Backend, Android & iOS)
- **`.github/workflows/ci.yml`**: Concurrency-guarded, least-privilege CI running frontend `tsc -b`, `vitest run`, `vite build`, native XML manifest validation, and backend `typecheck` + SQLite/R2/KV runtime tests (including Zero-Demo-Data Hygiene) on every PR/push to `main`.
- **`.github/workflows/backend.yml`**: Builds the Docker stack, fail-fast checks `/v1/health`, runs live Docker HTTP integration tests (`tests/docker.integration.test.ts`), applies remote D1 migrations (`--remote`) + deploys to Cloudflare Workers when secrets are configured, and runs a post-deploy production health smoke check.
- **`.github/workflows/android.yml`**: Path-filtered mobile build running `lintDebug`, `testDebugUnitTest`, `assembleDebug`, `assembleRelease`, and `bundleRelease` on `ubuntu-latest` (JDK 21) with production `VITE_DATA_MODE=api` and `VITE_API_BASE_URL`, SHA-256 checksum summary, and automatic GitHub Release asset attachment on `v*` tag push.
- **`.github/workflows/ios.yml`**: Runs on `macos-latest`, lints `Info.plist`, `PrivacyInfo.xcprivacy`, and `App.entitlements` via `plutil`, syncs Capacitor SwiftPM, builds the unsigned **iOS Simulator `.app.zip`**, exports an **`.ipa`** (unsigned by default, or App Store Connect signed when Apple signing secrets are set), publishes SHA-256 checksums, and attaches both files to GitHub Releases on `v*` tag push.

## Sharing Builds with Clients
- **Android**: Share **`app-debug.apk`** for immediate direct installation on Android phones (when Play Store release keystore secrets are not yet configured), or the signed Release APK / Play Store `.aab` once `ANDROID_KEYSTORE_BASE64` is added to GitHub Secrets.
- **iOS**: Share **`Orbit-unsigned.ipa`** (for Xcode / AltStore / Sideloadly / enterprise re-signing) and **`Orbit-iOS-Simulator.app.zip`** (for macOS Simulator), or TestFlight / App Store Connect signed `.ipa` once Apple Distribution secrets are configured.
