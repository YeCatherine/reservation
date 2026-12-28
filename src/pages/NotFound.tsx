import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Container, Link, Typography } from '@mui/material';

/**
 * Fallback for routes that do not exist.
 */
const NotFound: React.FC = () => (
  <Container sx={{ py: 4 }}>
    <Typography component="h1" variant="h4" gutterBottom>
      Page not found
    </Typography>
    <Typography gutterBottom>
      The page you are looking for does not exist.
    </Typography>
    {/* A themed link: the browser's default link colour follows the system
        scheme, not the page's theme, and fails contrast. */}
    <Link component={RouterLink} to="/book">
      Book a visit
    </Link>
  </Container>
);

export default NotFound;
