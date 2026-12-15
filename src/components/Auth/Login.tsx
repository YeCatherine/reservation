import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { mockApiEnabled } from '../../mock/enabled';
import {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const response = await axios.post('/api/auth/login', {
        name: username,
        password,
      });

      if (response.status === 200) {
        await login(username, password); // Assuming login function handles user state
        if (accountType === 'provider') {
          navigate('/provider');
        } else {
          navigate('/client');
        }
      }
    } catch (error) {
      //tslint:disable-next-line
      if (error.response && error.response.status === 401) {
        alert('Invalid username or password');
      } else {
        alert('An error occurred. Please try again.');
      }
    }
  };

  return (
    <Container component="main" maxWidth="xs">
      <Paper
        elevation={3}
        style={{ padding: '3rem', marginTop: '2rem', marginBottom: '3rem' }}
      >
        <Typography variant="h5" align="center">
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
                  borderColor: '#80B1A7',
                },
              }}
            >
              <Typography variant="subtitle1">
                {type === 'provider' ? 'Provider' : 'Client'}
              </Typography>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Typography variant="subtitle1" align="center">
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
