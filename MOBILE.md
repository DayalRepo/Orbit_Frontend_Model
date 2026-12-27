# Orbit Mobile (Android & iOS)

Orbit is packaged for native **Android** (Play Store) and **iOS** (App Store) using **Capacitor 9**, sharing the React 19 + Tailwind CSS v4 + Three.js codebase while calibrating typography, icon weights, avatar sizing, shadows, safe areas, haptics, hardware back navigation, deep links (`orbit://`), and camera/file bridges per platform.

## Platform Design System (iOS HIG & Android Material 3)
- **iOS (`.platform-ios`)**: Native `SF Pro` (`-apple-system`), `15px` body / `16px` section / `20px` title, crisp `0.5px` hairline borders, `44px` minimum touch targets, `OrbitBridgeViewController` (disables bounce, theme-matched backdrop, auto-reloads WebView if iOS terminates WebGL content process), `App.entitlements` (APNs), shared `App.xcscheme`, and `PrivacyInfo.xcprivacy`.
- **Android (`.platform-android`)**: Native `Roboto`, `14px` body / `15px` section / `20px` title, Material elevation shadows, `48dp` touch targets, Android 15+ (SDK 35–37) `WindowInsetsCompat` edge-to-edge handling + `SplashScreen.installSplashScreen(this)` in `MainActivity.java`, light/dark `colors.xml`, strict HTTPS `network_security_config.xml`, R8/ProGuard rules, and Gradle 9 compliant build files.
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
- **`.github/workflows/ci.yml`**: Concurrency-guarded, least-privilege CI running frontend `tsc -b`, `vitest run`, `vite build`, and backend `typecheck` + SQLite/R2/KV runtime tests on every PR/push to `main`.
- **`.github/workflows/backend.yml`**: Builds the Docker stack, fail-fast checks `/v1/health`, runs live Docker HTTP integration tests, applies D1 migrations + deploys to Cloudflare Workers in `environment: production`, and runs a post-deploy production health smoke check.
- **`.github/workflows/android.yml`**: Path-filtered mobile build running `lintDebug`, `testDebugUnitTest`, `assembleDebug`, `assembleRelease`, and `bundleRelease` on `ubuntu-latest` (JDK 21) with production `VITE_DATA_MODE=api` and `VITE_API_BASE_URL`.
- **`.github/workflows/ios.yml`**: Runs on `macos-latest`, lints `Info.plist`, `PrivacyInfo.xcprivacy`, and `App.entitlements` via `plutil`, syncs Capacitor SwiftPM, builds the unsigned **iOS Simulator `.app.zip`**, and exports an **`.ipa`** (unsigned by default, or App Store Connect signed when Apple signing secrets are set).
