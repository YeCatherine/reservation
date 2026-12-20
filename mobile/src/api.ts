import { Platform } from 'react-native';
import { createReservationClient } from '../../packages/api/src/client';

export type {
  Availability,
  Reservation,
  Slot,
  SignInMode,
  User,
} from '../../packages/api/src/client';
export { signInError } from '../../packages/api/src/client';

/**
 * The Reservation API (packages/api). The Android emulator reaches the
 * host machine at 10.0.2.2; the iOS simulator shares its network.
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_RESERVATION_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:5106' : 'http://127.0.0.1:5106')
).replace(/\/+$/, '');

export const api = createReservationClient(API_URL);
