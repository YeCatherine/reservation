import { useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { api, type Session } from './session';

export type DemoAccount = { handle: string; label: string };

/** Demo sign-in of the local Reservation API (DEMO_LOGIN=true). */
export default function SignIn({
  title,
  accounts,
  onSignedIn,
}: {
  title: string;
  accounts: DemoAccount[];
  onSignedIn: (s: Session) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const signIn = async (handle: string) => {
    setError(null);
    const { data, error: failed } = await api
      .POST('/auth/demo-login', { body: { handle } })
      .catch(() => ({ data: undefined, error: { message: 'offline' } }));
    if (!data) {
      setError(
        failed && 'message' in failed && failed.message === 'offline'
          ? 'The booking service cannot be reached. Check your connection and try again.'
          : 'Demo sign-in is not available on this server.'
      );
      return;
    }
    onSignedIn(data);
  };
  return (
    <Box component="section" aria-labelledby="sign-in">
      <Typography id="sign-in" component="h2" variant="h6" sx={{ mt: 2 }}>
        {title}
      </Typography>
      <Typography sx={{ mt: 1 }}>
        Demo accounts of the local booking service (started with
        DEMO_LOGIN=true):
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mt: 2, flexWrap: 'wrap' }}>
        {accounts.map((a, i) => (
          <Button
            key={a.handle}
            variant={i === 0 ? 'contained' : 'outlined'}
            onClick={() => signIn(a.handle)}
          >
            Continue as {a.label}
          </Button>
        ))}
      </Stack>
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
    </Box>
  );
}
