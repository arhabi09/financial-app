import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.naufal.financialapp',
  appName: 'Financial App',
  webDir: 'dist',
  // Keep the WebView origin stable to retain its Firebase session and offline cache.
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
  },
};

export default config;
