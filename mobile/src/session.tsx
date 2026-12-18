import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { savedAgendaKey } from './savedAgenda';
import { SessionContext, type Session } from './useSession';

/** Kept in the device keychain / keystore until sign-out or expiry. */
const KEY = 'reservation.session.v1';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Session) : null;
        if (saved && Date.parse(saved.expiresAt) > Date.now()) {
          api.signIn(saved.token);
          setSession(saved);
        } else if (raw) {
          void SecureStore.deleteItemAsync(KEY);
        }
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const signIn = useCallback(async (handle: string) => {
    const { data } = await api
      .POST('/auth/demo-login', { body: { handle } })
      .catch(() => ({ data: undefined }));
    if (!data)
      return 'The booking service cannot be reached, or demo sign-in is off.';
    api.signIn(data.token);
    await SecureStore.setItemAsync(KEY, JSON.stringify(data));
    setSession(data);
    return null;
  }, []);

  const signOut = useCallback(async () => {
    api.signOut();
    await SecureStore.deleteItemAsync(KEY);
    // The saved agenda belongs to this account only.
    if (session)
      await AsyncStorage.removeItem(savedAgendaKey(session.user.id)).catch(
        () => undefined
      );
    setSession(null);
  }, [session]);

  return (
    <SessionContext.Provider value={{ session, ready, signIn, signOut }}>
      {children}
    </SessionContext.Provider>
  );
}
