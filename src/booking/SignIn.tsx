import { useId, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { api, type Session } from './session';

export type DemoAccount = { handle: string; label: string };
type Mode = 'sign-in' | 'register';

const OFFLINE =
  'The booking service cannot be reached. Check your connection and try again.';

/** The message for a failed sign-in or sign-up, from the API's answer. */
export function signInError(
  mode: Mode,
  status: number | undefined,
  retryAfter: string | null
): string {
  if (status === undefined) return OFFLINE;
  if (status === 429) {
    const minutes = Math.max(1, Math.ceil(Number(retryAfter ?? 60) / 60));
    return `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  }
  if (mode === 'sign-in' && status === 401) return 'Wrong handle or password.';
  if (mode === 'register' && status === 409)
    return 'That handle is taken. Choose another one.';
  if (status === 400)
    return mode === 'register'
      ? 'Check the fields: handle 3–32 lowercase letters, digits, - or _; password at least 12 characters.'
      : 'Enter your handle and password.';
  return 'Something went wrong. Try again.';
}

/**
 * Sign-in to the Reservation API: handle and password, or a new account.
 * The demo accounts below work only on a local API started with
 * DEMO_LOGIN=true.
 */
export default function SignIn({
  title,
  accounts,
  role = 'client',
  onSignedIn,
}: {
  title: string;
  accounts: DemoAccount[];
  /** The role a new account gets on this screen. */
  role?: 'client' | 'provider';
  onSignedIn: (s: Session) => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const handleValue = handle.trim().toLowerCase();
    const request =
      mode === 'sign-in'
        ? api.POST('/auth/login', {
            body: { handle: handleValue, password },
          })
        : api.POST('/auth/register', {
            body: {
              handle: handleValue,
              password,
              displayName: displayName.trim() || handleValue,
              role,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            },
          });
    const result = await request.catch(() => undefined);
    setBusy(false);
    if (result?.data) {
      setPassword('');
      onSignedIn(result.data);
      return;
    }
    setError(
      signInError(
        mode,
        result?.response.status,
        result?.response.headers.get('retry-after') ?? null
      )
    );
  };

  const demo = async (demoHandle: string) => {
    setError(null);
    const { data, error: failed } = await api
      .POST('/auth/demo-login', { body: { handle: demoHandle } })
      .catch(() => ({ data: undefined, error: { message: 'offline' } }));
    if (!data) {
      setError(
        failed && 'message' in failed && failed.message === 'offline'
          ? OFFLINE
          : 'Demo sign-in is not available on this server.'
      );
      return;
    }
    onSignedIn(data);
  };

  const registering = mode === 'register';
  return (
    <Box component="section" aria-labelledby={`${id}-title`}>
      <Typography id={`${id}-title`} component="h2" variant="h6" sx={{ mt: 2 }}>
        {registering ? 'Create an account' : title}
      </Typography>
      <Box
        component="form"
        noValidate
        onSubmit={submit}
        sx={{ mt: 2, maxWidth: 420 }}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <Stack spacing={2}>
          {registering && (
            <TextField
              label="Your name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="name"
              inputProps={{ maxLength: 80 }}
            />
          )}
          <TextField
            label="Handle"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            helperText={
              registering ? '3–32 lowercase letters, digits, - or _' : undefined
            }
          />
          <TextField
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={registering ? 'new-password' : 'current-password'}
            required
            helperText={registering ? 'At least 12 characters' : undefined}
          />
          <Button type="submit" variant="contained" disabled={busy}>
            {registering ? 'Create account' : 'Sign in'}
          </Button>
        </Stack>
      </Box>
      {error && (
        <Alert
          id={`${id}-error`}
          severity="error"
          sx={{ mt: 2, maxWidth: 420 }}
        >
          {error}
        </Alert>
      )}
      <Typography sx={{ mt: 2 }}>
        {registering ? 'Already have an account? ' : 'New here? '}
        <Link
          component="button"
          type="button"
          onClick={() => {
            setMode(registering ? 'sign-in' : 'register');
            setError(null);
          }}
        >
          {registering ? 'Sign in' : 'Create an account'}
        </Link>
      </Typography>
      <Divider sx={{ my: 3 }} />
      <Typography>
        Demo accounts of the local booking service (password
        local-demo-password, or one click when it runs with DEMO_LOGIN=true):
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mt: 2, flexWrap: 'wrap' }}>
        {accounts.map((a, i) => (
          <Button
            key={a.handle}
            variant={i === 0 ? 'contained' : 'outlined'}
            onClick={() => demo(a.handle)}
          >
            Continue as {a.label}
          </Button>
        ))}
      </Stack>
    </Box>
  );
}
