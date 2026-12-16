/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" bundles and starts the Mirage mock API in production builds. */
  readonly VITE_USE_MOCK_API?: string;
  /** Base URL of the Reservation API used by /book. */
  readonly VITE_RESERVATION_API_URL?: string;
}
