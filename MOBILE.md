# Orbit Mobile (Android & iOS)

Orbit is packaged for native **Android** (Play Store) and **iOS** (App Store) using **Capacitor 9**, preserving the shared React 19 + Tailwind CSS v4 + Three.js execution UI while adapting typography, icon stroke weights, avatar sizing, shadows, safe areas, haptics, hardware back navigation, deep links (`orbit://`), and camera/file bridges per platform.

## Platform Design System (iOS HIG & Android Material 3)
- **iOS (`.platform-ios`)**: Native `SF Pro` (`-apple-system`), `15px` body / `16px` section / `20px` title, crisp `0.5px` hairline borders, translucent frosted bars, `1.65–2.1` icon strokes, and `44px` minimum touch targets.
- **Android (`.platform-android`)**: Native `Roboto`, `14px` body / `15px` section / `20px` title, Material elevation shadows, `1.85–2.2` icon strokes, edge-to-edge `MainActivity.java` insets, and `48px` touch targets.
- **Codes & Tabular Metrics**: `Inter Variable` with OpenType `'cv05'`, `'cv08'` and `tabular-nums` (`.font-code` / `.tnum`) so codes like `TASK-1031`, `NEED-4012`, `NCR-041`, and `INV-5011` stay unambiguous.
- **Browser Preview**: Append `?platform=ios` or `?platform=android` in `npm run dev` to preview platform styling in desktop Chrome/DevTools.

## Local Android Builds (Windows)
1. Install dependencies, run tests, build web assets, and sync Capacitor:
   ```powershell
   npm ci
   npm test
   npm run build
   npx cap sync
   ```
2. Run Android Lint, Unit Tests, and Build Debug APK / Release APK / Release AAB:
   ```powershell
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   $env:GRADLE_OPTS = "-Djava.net.preferIPv4Stack=true"
   cd android
   .\gradlew.bat lintDebug testDebugUnitTest assembleDebug assembleRelease bundleRelease --no-daemon
   ```
3. Install on a connected USB Android device:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

## Automated GitHub CI/CD (Web, Backend, Android & iOS)
- **`.github/workflows/ci.yml`**: Runs frontend `tsc -b`, `vitest run`, `vite build`, and backend `typecheck` + SQLite/R2/KV runtime tests on every PR/push to `main`.
- **`.github/workflows/backend.yml`**: Builds the Docker container, verifies `/v1/health`, runs live Docker HTTP integration tests, and deploys to Cloudflare Workers + D1 on `main` when `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_D1_DATABASE_ID` secrets are configured.
- **`.github/workflows/android.yml`**: Runs `lintDebug`, `testDebugUnitTest`, `assembleDebug`, `assembleRelease`, and `bundleRelease` on `ubuntu-latest` (JDK 21). Signs release artifacts when `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` secrets are configured.
- **`.github/workflows/ios.yml`**: Runs on `macos-latest`, runs `npx cap sync ios`, builds an unsigned **iOS Simulator `.app.zip`**, and exports an **`.ipa`** (unsigned by default, or manually signed for App Store Connect / TestFlight with proper keychain partition list & UUID provisioning profile installation when `APPLE_CERTIFICATE_BASE64`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_PROVISIONING_PROFILE_BASE64`, and `APPLE_TEAM_ID` secrets are added). Includes `PrivacyInfo.xcprivacy` bundled in `App.app` and APNs registration delegates in `AppDelegate.swift`.
