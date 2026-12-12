import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.gaokao.mathpractice',
  appName: '数学刷题',
  webDir: 'dist',
  android: {
    allowMixedContent: true
  }
};

export default config;
