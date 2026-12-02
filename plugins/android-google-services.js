/**
 * Expo config plugin: registers the Android app with Firebase Cloud Messaging (D-102).
 *
 * Expo Push delivers to Android through FCM, which needs google-services.json in the native
 * project. The release workflow decodes it from a secret and names it in
 * GOOGLE_SERVICES_JSON_PATH; without that variable the build has no FCM and push stays off, so
 * local and Expo Go builds need no Firebase file. A path that is set but missing fails the build:
 * it means the CI step broke, and an APK that silently can't receive pushes is worse.
 */
const fs = require('node:fs');

/**
 * @param {import('expo/config').ExpoConfig} config - The app config.
 * @returns {import('expo/config').ExpoConfig} The config, with android.googleServicesFile set
 *   when GOOGLE_SERVICES_JSON_PATH names a file.
 * @throws {Error} When GOOGLE_SERVICES_JSON_PATH is set but the file does not exist.
 */
function withGoogleServices(config) {
  const file = process.env.GOOGLE_SERVICES_JSON_PATH?.trim();
  if (!file) return config;
  if (!fs.existsSync(file)) {
    throw new Error(`GOOGLE_SERVICES_JSON_PATH names a file that does not exist: ${file}`);
  }
  return { ...config, android: { ...config.android, googleServicesFile: file } };
}

module.exports = withGoogleServices;
