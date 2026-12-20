import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, signInError, type SignInMode } from './api';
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

  const keep = useCallback(async (data: Session) => {
    api.signIn(data.token);
    await SecureStore.setItemAsync(KEY, JSON.stringify(data));
    setSession(data);
  }, []);

  const answer = useCallback(
    async (
      mode: SignInMode,
      request: Promise<{ data?: Session; response: Response }>
    ) => {
      const result = await request.catch(() => undefined);
      if (result?.data) {
        await keep(result.data);
        return null;
      }
      return signInError(
        mode,
        result?.response.status,
        result?.response.headers.get('retry-after') ?? null
      );
    },
    [keep]
  );

  const signInWithPassword = useCallback(
    (handle: string, password: string) =>
      answer(
        'sign-in',
        api.POST('/auth/login', {
          body: { handle: handle.trim().toLowerCase(), password },
        })
      ),
    [answer]
  );

  const register = useCallback(
    (account: { handle: string; displayName: string; password: string }) => {
      const handle = account.handle.trim().toLowerCase();
      return answer(
        'register',
        api.POST('/auth/register', {
          body: {
            handle,
            displayName: account.displayName.trim() || handle,
            password: account.password,
            role: 'client',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
        })
      );
    },
    [answer]
  );

  const signOut = useCallback(async () => {
    // Ends the session on the server too; offline it still signs out here.
    void api.logout();
    await SecureStore.deleteItemAsync(KEY);
    // The saved agenda belongs to this account only.
    if (session)
      await AsyncStorage.removeItem(savedAgendaKey(session.user.id)).catch(
        () => undefined
      );
    setSession(null);
  }, [session]);

  return (
    <SessionContext.Provider
      value={{ session, ready, signIn, signInWithPassword, register, signOut }}
    >
      {children}
    </SessionContext.Provider>
  );
}
