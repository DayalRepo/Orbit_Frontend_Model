import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.orbit.app',
  appName: 'Orbit',
  webDir: 'dist',
  backgroundColor: '#F7F6F3',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  ios: {
    allowsLinkPreview: false,
    contentInset: 'never',
    backgroundColor: '#F7F6F3',
    preferredContentMode: 'mobile',
  },
  android: {
    backgroundColor: '#F7F6F3',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      launchFadeOutDuration: 180,
      backgroundColor: '#F7F6F3',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#F7F6F3',
    },
    SystemBars: {
      insetsHandling: 'disable',
    },
    Keyboard: {
      resize: 'native',
      autoBackdropColor: 'dom',
    },
  },
}

export default config
