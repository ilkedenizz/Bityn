import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bityn.app',
  appName: 'BITYN',
  webDir: 'dist',
  backgroundColor: '#11131C',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#11131C',
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      launchFadeOutDuration: 220,
      backgroundColor: '#11131C',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#11131C',
    },
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
      hidden: false,
    },
    App: {
      disableBackButtonHandler: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_bityn',
      iconColor: '#7B6EF6',
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
  },
};

export default config;
