import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'DailyWorkApp',
  slug: 'dailyworkapp',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'dailyworkapp',
  userInterfaceStyle: 'automatic',

  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.dailywork.app',
  },

  android: {
    package: 'com.dailywork.app',
    versionCode: 1,
  },

  web: {
    bundler: 'metro',
    output: 'static',
  },

  plugins: [
    'expo-router',
    'expo-font',
    'expo-sqlite',
    'expo-local-authentication',
    '@react-native-community/datetimepicker',
    'expo-sharing',
    'expo-splash-screen',
    'expo-notifications',
  ],

  experiments: {
    typedRoutes: false,
  },

  extra: {
    eas: {
      projectId: '5ea609bc-8481-4222-b731-da663459db42',
    },
  },
};

export default config;