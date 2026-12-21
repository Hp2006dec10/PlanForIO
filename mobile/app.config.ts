import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Planforio', slug: 'planforio-mobile', version: '1.0.0',
  scheme: 'planforio', orientation: 'default', userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: { supportsTablet: true, bundleIdentifier: 'com.planforio.mobile' },
  android: {
    package: 'com.planforio.mobile',
    permissions: ['android.permission.SCHEDULE_EXACT_ALARM'],
    adaptiveIcon: {
      backgroundColor: '#18181b',
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/monochrome-icon.png',
    },
  },
  web: { favicon: './assets/brand.png' },
  plugins: ['./plugins/with-room-constructors.cjs', './plugins/with-notification-actions.cjs', 'expo-secure-store', 'expo-font', '@react-native-community/datetimepicker', 'expo-notifications', 'expo-background-task'],
};
export default config;
