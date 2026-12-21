/**
 * The remote's one exposed module ("./entry"): the booking screen behind
 * the mount contract in @reservation/booking-contract. It renders into its own React root
 * with the host's theme mode and API URL, so nothing else crosses the
 * boundary.
 */
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import getLPTheme from '../../../src/components/ui/components/getLPTheme';
import BookVisit from '../../../src/booking/BookVisit';
import { configureApi } from '../../../src/booking/session';
import pkg from '../package.json';
import {
  CONTRACT_VERSION,
  type BookingProps,
  type BookingRemote,
} from '@reservation/booking-contract';

/** A render error inside the remote is reported to the host, not swallowed. */
class Boundary extends Component<
  { onError?: (error: Error) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function render(root: Root, props: BookingProps) {
  configureApi(props.apiUrl);
  root.render(
    <StrictMode>
      <Boundary onError={props.onError}>
        <ThemeProvider theme={createTheme(getLPTheme(props.colorMode))}>
          <BookVisit />
        </ThemeProvider>
      </Boundary>
    </StrictMode>
  );
}

const remote: BookingRemote = {
  // A test build can claim another contract (compatibility tests only).
  contractVersion:
    import.meta.env.VITE_BOOKING_CONTRACT_OVERRIDE || CONTRACT_VERSION,
  remoteVersion: pkg.version,
  mount(element, props) {
    const root = createRoot(element);
    render(root, props);
    return {
      update: (next) => render(root, next),
      unmount: () => root.unmount(),
    };
  },
};

export default remote;
