import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toApiError } from '../../utils/api';
import { mockApiEnabled } from '../../mock/enabled';
import {
  Alert,
  Button,
  Container,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';

const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'provider' | 'client'>(
    'provider'
  );
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      navigate(accountType === 'provider' ? '/provider' : '/client');
    } catch (failure) {
      const apiError = toApiError(failure);
      // Shown next to the form (role=alert) instead of a blocking alert().
      setError(
        apiError.status === 401
          ? 'Invalid username or password.'
          : apiError.message
      );
    }
  };

  return (
    <Container maxWidth="xs">
      <Paper
        elevation={3}
        style={{ padding: '3rem', marginTop: '2rem', marginBottom: '3rem' }}
      >
        <Typography variant="h5" component="h2" align="center">
          Choose Account Type
        </Typography>
        <ToggleButtonGroup
          exclusive
          fullWidth
          aria-label="Account type"
          value={accountType}
          onChange={(_event, value: 'provider' | 'client' | null) => {
            // Keep one option selected: ignore clicks on the active option.
            if (value) setAccountType(value);
          }}
          sx={{ my: 2, gap: 2 }}
        >
          {(['provider', 'client'] as const).map((type) => (
            <ToggleButton
              key={type}
              value={type}
              sx={{
                py: 2,
                textTransform: 'none',
                // Separated cards instead of a joined button group.
                border: '2px solid',
                borderColor: 'divider',
                '&.MuiToggleButtonGroup-grouped': {
                  borderRadius: 1,
                  borderLeft: '2px solid',
                  borderColor: 'divider',
                },
                '&.Mui-selected, &.Mui-selected.MuiToggleButtonGroup-grouped': {
                  borderColor: 'primary.main',
                },
                // The group's styles remove the theme's focus ring.
                '&.Mui-focusVisible': {
                  outline: '3px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: '2px',
                },
              }}
            >
              {/* subtitle1 renders an h6 by default: not a heading here. */}
              <Typography variant="subtitle1" component="span">
                {type === 'provider' ? 'Provider' : 'Client'}
              </Typography>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Typography variant="subtitle1" component="p" align="center">
          Hello {accountType}!
        </Typography>
        <Typography
          variant="body2"
          align="center"
          style={{ marginBottom: '1rem' }}
        >
          Please fill out the form below to get started
        </Typography>
        <form onSubmit={handleSubmit}>
          <TextField
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            fullWidth
            margin="normal"
            variant="outlined"
            required
          />
          <TextField
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            fullWidth
            margin="normal"
            variant="outlined"
            required
          />
          <Button
            type="submit"
            variant="contained"
            color="primary"
            fullWidth
            style={{ marginTop: '1rem' }}
          >
            Login
          </Button>
          {error && (
            <Alert severity="error" role="alert" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          {/* Demo shortcuts only work against the mock API's seeded users. */}
          {mockApiEnabled && (
            <>
              <Button
                variant="outlined"
                color="primary"
                fullWidth
                style={{ marginTop: '1rem' }}
                onClick={async () => {
                  await login('provider1', 'provider1');
                  navigate('/provider');
                }}
              >
                Authorize as Demo Provider
              </Button>
              <Button
                variant="outlined"
                color="primary"
                fullWidth
                style={{ marginTop: '1rem' }}
                onClick={async () => {
                  await login('client1', 'client1');
                  navigate('/client');
                }}
              >
                Authorize as Demo client
              </Button>
            </>
          )}
        </form>
      </Paper>
    </Container>
  );
};

export default Login;
