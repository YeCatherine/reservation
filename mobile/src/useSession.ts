import { createContext, useContext } from 'react';
import type { User } from './api';

export type Session = { token: string; expiresAt: string; user: User };

export type SessionState = {
  session: Session | null;
  ready: boolean;
  signIn: (handle: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

export const SessionContext = createContext<SessionState | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}
