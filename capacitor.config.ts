import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.naufal.financialapp',
  appName: 'Financial App',
  webDir: 'dist',
  // All data lives in IndexedDB, which is bound to this origin (https://localhost).
  // NEVER change scheme or hostname after the first install: every stored record would be orphaned.
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
  },
};

export default config;
