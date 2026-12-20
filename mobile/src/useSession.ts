import { createContext, useContext } from 'react';
import type { User } from './api';

export type Session = { token: string; expiresAt: string; user: User };

export type SessionState = {
  session: Session | null;
  ready: boolean;
  /** Demo sign-in by handle (API started with DEMO_LOGIN=true). */
  signIn: (handle: string) => Promise<string | null>;
  /** Handle and password; returns the message to show, or null. */
  signInWithPassword: (
    handle: string,
    password: string
  ) => Promise<string | null>;
  /** Creates a client account and signs it in. */
  register: (account: {
    handle: string;
    displayName: string;
    password: string;
  }) => Promise<string | null>;
  signOut: () => Promise<void>;
};

export const SessionContext = createContext<SessionState | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}
