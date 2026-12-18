import Constants from 'expo-constants';

/** The app's version from app.json, shown so support and tests can tell builds apart. */
export const APP_VERSION = Constants.expoConfig?.version ?? 'unknown';
