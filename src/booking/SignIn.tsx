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
import {
  SERVICE_UNREACHABLE,
  signInError,
  type SignInMode,
} from '@reservation/api/client';
import { api, type Session } from './session';

export type DemoAccount = { handle: string; label: string };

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
  const [mode, setMode] = useState<SignInMode>('sign-in');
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
          ? SERVICE_UNREACHABLE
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
