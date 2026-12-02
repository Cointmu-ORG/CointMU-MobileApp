import { setUpTests } from 'react-native-reanimated';

// Global test setup: no test touches real native storage or a real RPC (conventions: testing).

// Public test values only; RPC calls are mocked wherever a provider is used.
process.env.EXPO_PUBLIC_RPC_URLS = 'http://rpc.test.invalid,https://rpc2.test.invalid';
process.env.EXPO_PUBLIC_CHAIN_ID = '1912';
// Tests never report anywhere: no DSN (a developer's .env may hold one), and the SDK is a stub.
delete process.env.EXPO_PUBLIC_GLITCHTIP_DSN;
// Staking is off by default (D-99); a test that needs it turns it on itself.
delete process.env.EXPO_PUBLIC_FEATURE_STAKING;
// Announcements and push are off by default (D-101, D-102); their tests read their own config.
delete process.env.EXPO_PUBLIC_ANNOUNCE_FEED_URL;
delete process.env.EXPO_PUBLIC_ANNOUNCE_SIGNER;
delete process.env.EXPO_PUBLIC_PUSH_TOKENS_URL;
delete process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  close: jest.fn(async () => undefined),
  flush: jest.fn(async () => true),
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  reactNativeErrorHandlersIntegration: jest.fn(() => ({ name: 'ReactNativeErrorHandlers' })),
  dedupeIntegration: jest.fn(() => ({ name: 'Dedupe' })),
  createReactNativeRewriteFrames: jest.fn(() => ({ name: 'RewriteFrames' })),
  deviceContextIntegration: jest.fn(() => ({ name: 'DeviceContext' })),
}));

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 5,
    __store: store,
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-local-authentication', () => ({
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
  supportedAuthenticationTypesAsync: jest.fn(async () => []),
  hasHardwareAsync: jest.fn(async () => false),
  isEnrolledAsync: jest.fn(async () => false),
  authenticateAsync: jest.fn(async () => ({ success: false, error: 'not_available' })),
}));

// Native notifications are a stub: permission undetermined, no token, no tap (D-102).
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ status: 'undetermined', granted: false })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied', granted: false })),
  getExpoPushTokenAsync: jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test]' })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  setNotificationHandler: jest.fn(),
}));

setUpTests();

beforeEach(async () => {
  jest.requireMock<{ __store: Map<string, string> }>('expo-secure-store').__store.clear();
  await jest
    .requireMock<{ clear: () => Promise<void> }>('@react-native-async-storage/async-storage')
    .clear();
});
