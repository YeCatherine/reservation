import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useAuth } from '../components/Auth/context/AuthContext.tsx';
import { Container, Link, Typography } from '@mui/material';

const NoAccess: React.FC = () => {
  const { user } = useAuth();

  return (
    <Container sx={{ py: 4 }}>
      <Typography variant="h5" component="h2" gutterBottom>
        Access Denied
      </Typography>
      <Typography>You do not have access to this page.</Typography>
      <Typography>
        Please{' '}
        {/* A themed link: the browser's default link colour follows the
            system dark scheme and fails contrast on this light page. */}
        <Link component={RouterLink} to={user ? '/client' : '/'}>
          go back
        </Link>{' '}
        to the home page.
      </Typography>
    </Container>
  );
};
export default NoAccess;
