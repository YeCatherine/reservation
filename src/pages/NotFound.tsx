import React from 'react';
import { Link } from 'react-router-dom';
import { Container } from '@mui/material';

/**
 * Fallback for routes that do not exist.
 */
const NotFound: React.FC = () => (
  <Container>
    <h2>Page not found</h2>
    <p>The page you are looking for does not exist.</p>
    <p>
      <Link to="/login">Go to login</Link>
    </p>
  </Container>
);

export default NotFound;
