import type { CapacitorConfig } from '@capacitor/cli';
import { existsSync } from 'node:fs';

const entryEdition = process.env.CDGUARD_ANDROID_EDITION === 'entry';
const config: CapacitorConfig = {
  appId: entryEdition ? 'com.cdguard.app.entry' : 'com.cdguard.app',
  appName: entryEdition ? 'CDGuard Nhập liệu' : 'CDGuard',
  // Firebase's native SDK needs real project configuration before it can initialize.
  includePlugins: !entryEdition && existsSync('android/app/google-services.json') ? ['@capacitor-firebase/authentication'] : [],
  webDir: process.env.CDGUARD_APK_WEB_DIR || 'dist',
  plugins: {
    FirebaseAuthentication: { providers: ['google.com'], skipNativeAuth: false },
    // Built into Capacitor 8; CSS reserves the safe frame once, without extra plugins.
    SystemBars: { insetsHandling: 'css', style: 'LIGHT', hidden: false }
  },
  android: {
    backgroundColor: '#1A3D2B'
  }
};

export default config;
