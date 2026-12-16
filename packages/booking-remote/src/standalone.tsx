/**
 * The remote on its own page (npm run dev / preview in this package), for
 * working on it without the host. Uses the same mount contract.
 */
import remote from './entry';

remote.mount(document.getElementById('booking')!, {
  apiUrl: import.meta.env.VITE_RESERVATION_API_URL || 'http://127.0.0.1:5106',
  colorMode: 'light',
});
