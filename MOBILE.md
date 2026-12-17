# Orbit Mobile (Android & iOS)

Orbit is packaged for native **Android** and **iOS** using **Capacitor 9**, preserving the shared React 19 + Tailwind CSS v4 execution UI while adapting typography, icons, shadows, safe areas, haptics, hardware back navigation, and file/camera bridges per platform.

## Platform Typography & Design Tokens
- **UI & Prose**: Native system fonts (`SF Pro` on iOS via `-apple-system`, `Roboto` on Android) defined under `:root.platform-ios` and `:root.platform-android` in `src/styles/globals.css`.
- **Codes & Tabular Metrics**: `Inter Variable` with OpenType `'cv05'`, `'cv08'` and `tabular-nums` (`.font-code` / `.tnum`) so codes like `TASK-1031`, `REQ-2041`, and `Floor 12` stay unambiguous.
- **Browser Preview**: Append `?platform=ios` or `?platform=android` in `npm run dev` to preview platform styling in desktop Chrome/DevTools.

## Local Android Builds (Windows)
1. Install dependencies and build web assets:
   ```bash
   npm ci
   npm test
   npm run build
   npx cap sync android
   ```
2. Build Debug APK / Release APK / Release AAB:
   ```powershell
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   $env:GRADLE_OPTS = "-Djava.net.preferIPv4Stack=true"
   cd android
   .\gradlew.bat assembleDebug assembleRelease bundleRelease --no-daemon
   ```
3. Install on a connected USB Android device:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

## Automated GitHub CI/CD (Android & iOS)
- **`.github/workflows/ci.yml`**: Runs `tsc -b`, `vitest run`, and `vite build` on every push/PR to `main`.
- **`.github/workflows/android.yml`**: Builds `app-debug.apk`, `app-release.apk`, and `app-release.aab` on `ubuntu-latest` (JDK 21). Optionally signs release builds when `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` secrets are configured.
- **`.github/workflows/ios.yml`**: Runs on `macos-latest` (no local Mac required), executes `npx cap sync ios` to wire SwiftPM plugins, builds an unsigned **iOS Simulator `.app.zip`**, and exports an **`.ipa`** (unsigned by default, or signed for App Store Connect/TestFlight when `APPLE_CERTIFICATE_BASE64`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_PROVISIONING_PROFILE_BASE64`, and `APPLE_TEAM_ID` secrets are added).
