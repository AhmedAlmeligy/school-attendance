const fs = require('fs');
const path = require('path');

/**
 * Everything is configured in app.json. The only thing handled here is
 * android.googleServicesFile: Expo prebuild throws when that path does not
 * exist ("Cannot copy google-services.json ..."), so the key is dropped while
 * the Firebase config file is absent and kept automatically once it appears.
 * android/app/build.gradle also applies the google-services plugin only when
 * the file exists, so Gradle builds work with or without it.
 */
let warnedMissingGoogleServices = false;

module.exports = ({ config }) => {
  const plugins = config.plugins || [];
  const hasTimePicker = plugins.some(
    (plugin) =>
      (Array.isArray(plugin) ? plugin[0] : plugin) ===
      '@react-native-community/datetimepicker'
  );
  if (!hasTimePicker) {
    config = { ...config, plugins: [...plugins, '@react-native-community/datetimepicker'] };
  }

  const android = config.android || {};
  const googleServicesFile = android.googleServicesFile;

  if (!googleServicesFile || fs.existsSync(path.resolve(__dirname, googleServicesFile))) {
    return config;
  }

  const { googleServicesFile: missingFile, ...androidWithoutGoogleServices } = android;
  if (!warnedMissingGoogleServices) {
    warnedMissingGoogleServices = true;
    console.warn(
      `[app.config.js] ${missingFile} not found - building without Firebase Cloud Messaging config. ` +
        'Add the file from your Firebase project to enable Android push notifications.'
    );
  }

  return { ...config, android: androidWithoutGoogleServices };
};
